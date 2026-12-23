// ==========================================================================
// INFRASTRUCTURE - Ollama Chat Repository
// ==========================================================================
// Habla con Ollama desde el navegador con `ollama/browser`. El cliente se crea
// en cada operación a partir de los ajustes actuales: el usuario puede cambiar
// la URL con el chat abierto y no se debe seguir hablando con la anterior.
// ==========================================================================

import { Injectable, inject } from '@angular/core';
import {
  Ollama,
  type AbortableAsyncIterator,
  type ChatResponse,
  type Message as OllamaMessage,
  type Tool as OllamaTool
} from 'ollama/browser';

import { TEMPERATURE } from '../../domain/rules/assistant-limits';
import { AssistantError } from '../../domain/entities/assistant-error.entity';
import { ChatChunk, ChatRequest } from '../../domain/entities/chat.entity';
import { LlmModel, supportsThinking } from '../../domain/entities/llm-model.entity';
import { Message } from '../../domain/entities/message.entity';
import { ToolInfo } from '../../domain/entities/tool-info.entity';
import { LlmRepository } from '../../domain/repositories/llm.repository';
import { ASSISTANT_FETCH, OLLAMA_SETTINGS } from '../assistant-connection.tokens';
import { isHttpUrl } from '../assistant-url';
import { classifyOllamaError, isAbortError } from '../errors/assistant-error-classifier';

/**
 * Historial del dominio → mensajes de Ollama. El razonamiento de los turnos con
 * tools solo se reenvía dentro del turno en curso (lo posterior al último mensaje
 * del usuario): el de turnos anteriores no le sirve al modelo y, con un modelo que
 * razona largo, llenaba la ventana hasta que Ollama descartaba el principio del
 * prompt —instrucciones y tools incluidas— sin avisar.
 */
export function toOllamaMessages(messages: readonly Message[]): OllamaMessage[] {
  let lastUser = -1;
  messages.forEach((message, index) => {
    if (message.role === 'user') {
      lastUser = index;
    }
  });

  return messages.map((message, index) => toOllamaMessage(message, index > lastUser));
}

/** Mensaje del dominio → mensaje de Ollama. */
export function toOllamaMessage(message: Message, withThinking = true): OllamaMessage {
  if (message.role === 'tool') {
    return {
      role: 'tool',
      content: message.content,
      ...(message.toolResult ? { tool_name: message.toolResult.toolName } : {})
    };
  }

  if (message.role === 'assistant' && message.toolCalls?.length) {
    return {
      role: 'assistant',
      content: message.content,
      // El razonamiento solo se reenvía en los turnos con tools y dentro del turno en
      // curso (ver `toOllamaMessages`): ahí el modelo lo necesita para seguir su hilo;
      // en una respuesta normal o en un turno anterior solo gastaría contexto.
      ...(withThinking && message.thinking ? { thinking: message.thinking } : {}),
      tool_calls: message.toolCalls.map(call => ({
        function: { name: call.name, arguments: { ...call.arguments } }
      }))
    };
  }

  return { role: message.role, content: message.content };
}

/**
 * Tool del dominio → tool de Ollama. El JSON Schema se entrega tal como lo
 * publica el servidor MCP.
 */
export function toOllamaTool(tool: ToolInfo): OllamaTool {
  return {
    type: 'function',
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.inputSchema as NonNullable<OllamaTool['function']['parameters']>
    }
  };
}

/** Fragmento de Ollama → fragmento del dominio; `null` si no trae nada. */
export function toChunk(response: ChatResponse): ChatChunk | null {
  const { content, thinking, tool_calls } = response.message;
  const toolCalls = tool_calls?.map(call => ({
    name: call.function.name,
    arguments: call.function.arguments
  }));

  if (!content && !thinking && !toolCalls?.length) {
    return null;
  }

  return {
    ...(content ? { content } : {}),
    ...(thinking ? { thinking } : {}),
    ...(toolCalls?.length ? { toolCalls } : {})
  };
}

@Injectable()
export class OllamaChatRepository extends LlmRepository {
  private readonly settings = inject(OLLAMA_SETTINGS);
  private readonly fetchFn = inject(ASSISTANT_FETCH);

  async *chat(request: ChatRequest, signal?: AbortSignal): AsyncGenerator<ChatChunk> {
    if (signal?.aborted) {
      return;
    }

    const url = this.settings().url;
    const client = this.client(url);

    let stream: AbortableAsyncIterator<ChatResponse>;
    try {
      stream = await this.openStream(client, request);
    } catch (error) {
      if (signal?.aborted || isAbortError(error)) {
        return;
      }
      throw classifyOllamaError(error, url);
    }

    // `signal` llegó mientras se abría la conexión: no hay nada que leer.
    if (signal?.aborted) {
      stream.abort();
      return;
    }

    const onAbort = (): void => stream.abort();
    signal?.addEventListener('abort', onAbort, { once: true });

    try {
      for await (const response of stream) {
        const chunk = toChunk(response);
        if (chunk) {
          yield chunk;
        }
      }
    } catch (error) {
      // Cancelar corta la lectura con un AbortError: es lo pedido, no un fallo.
      if (signal?.aborted || isAbortError(error)) {
        return;
      }
      throw classifyOllamaError(error, url);
    } finally {
      signal?.removeEventListener('abort', onAbort);
    }
  }

  async listModels(): Promise<LlmModel[]> {
    const url = this.settings().url;
    const client = this.client(url);

    try {
      const { models } = await client.list();
      const withCapabilities = await Promise.all(
        models.map(async model => ({
          name: model.name,
          capabilities: await this.capabilitiesOf(client, model.name)
        }))
      );
      return withCapabilities.sort((a, b) => a.name.localeCompare(b.name));
    } catch (error) {
      throw classifyOllamaError(error, url);
    }
  }

  // ── Privado ──────────────────────────────────────────────────────────────

  private openStream(
    client: Ollama,
    request: ChatRequest
  ): Promise<AbortableAsyncIterator<ChatResponse>> {
    return client.chat({
      model: request.model.name,
      messages: toOllamaMessages(request.messages),
      tools: request.tools.map(toOllamaTool),
      stream: true,
      // Sin razonamiento: es varias veces más rápido y no agota el tope de la
      // respuesta. Hay que pedirlo (qwen3 razona si no se dice nada), y solo a los
      // modelos que lo declaran: a otro, la petición le sentaría mal.
      ...(supportsThinking(request.model) ? { think: false } : {}),
      options: {
        num_ctx: request.contextLength,
        num_predict: request.maxTokens,
        temperature: TEMPERATURE
      }
    });
  }

  /** Un modelo del que no se puede leer la ficha no tumba la lista: se muestra sin capacidades. */
  private async capabilitiesOf(client: Ollama, model: string): Promise<string[]> {
    try {
      return (await client.show({ model })).capabilities ?? [];
    } catch {
      return [];
    }
  }

  private client(url: string): Ollama {
    // La librería cae en 127.0.0.1 con una URL vacía (hablaría en silencio con OTRO
    // Ollama) y deforma una URL absurda en lugar de rechazarla. Se valida aquí.
    const trimmed = url.trim();
    if (!trimmed) {
      throw new AssistantError('ollama-error', 'No hay URL de Ollama configurada.');
    }
    if (!isHttpUrl(trimmed)) {
      throw new AssistantError(
        'ollama-error',
        `La URL de Ollama no es válida: "${url}". Debe empezar por http:// o https://, ` +
          'p. ej. http://192.168.1.10:11434.'
      );
    }

    return new Ollama({ host: trimmed, fetch: this.fetchFn });
  }
}
