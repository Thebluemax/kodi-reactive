// ==========================================================================
// INFRASTRUCTURE - OpenAI-compatible Chat Repository
// ==========================================================================
// Habla con cualquier servidor que ofrezca la API de Chat Completions de OpenAI
// (LM Studio, llama.cpp, vLLM, LiteLLM, OpenRouter, un proxy...) con `fetch` y
// SSE, sin SDK. Los ajustes se leen en cada operación: el usuario puede cambiar
// la URL o la API key con el chat abierto.
// ==========================================================================

import { Injectable, inject } from '@angular/core';

import { AssistantError } from '../../domain/entities/assistant-error.entity';
import { ChatChunk, ChatRequest } from '../../domain/entities/chat.entity';
import { LlmModel } from '../../domain/entities/llm-model.entity';
import { Message } from '../../domain/entities/message.entity';
import { ToolInfo } from '../../domain/entities/tool-info.entity';
import { LlmRepository } from '../../domain/repositories/llm.repository';
import { ASSISTANT_FETCH, OPENAI_SETTINGS } from '../assistant-connection.tokens';
import { isHttpUrl } from '../assistant-url';
import {
  OpenAiHttpError,
  classifyOpenAiError,
  isAbortError
} from '../errors/assistant-error-classifier';

/** Mensaje en el formato de Chat Completions. */
export interface OpenAiMessage {
  readonly role: 'system' | 'user' | 'assistant' | 'tool';
  readonly content: string | null;
  readonly tool_calls?: readonly {
    readonly id: string;
    readonly type: 'function';
    readonly function: { readonly name: string; readonly arguments: string };
  }[];
  readonly tool_call_id?: string;
}

export interface OpenAiTool {
  readonly type: 'function';
  readonly function: {
    readonly name: string;
    readonly description: string;
    readonly parameters: unknown;
  };
}

/** Historial del dominio → mensajes de Chat Completions. */
export function toOpenAiMessages(messages: readonly Message[]): OpenAiMessage[] {
  return messages.map(toOpenAiMessage);
}

/**
 * Mensaje del dominio → mensaje de Chat Completions. El `id` de cada `ToolCall`
 * (propio de la app) hace de `tool_call_id`: basta con que la llamada y su
 * resultado compartan el mismo. El razonamiento no se reenvía: los servidores no
 * lo aceptan de forma uniforme.
 */
export function toOpenAiMessage(message: Message): OpenAiMessage {
  if (message.role === 'tool') {
    return {
      role: 'tool',
      content: message.content,
      tool_call_id: message.toolResult?.callId ?? ''
    };
  }

  if (message.role === 'assistant' && message.toolCalls?.length) {
    return {
      role: 'assistant',
      content: message.content || null,
      tool_calls: message.toolCalls.map(call => ({
        id: call.id,
        type: 'function',
        function: { name: call.name, arguments: JSON.stringify(call.arguments) }
      }))
    };
  }

  return { role: message.role, content: message.content };
}

/** Tool del dominio → function calling de OpenAI. El JSON Schema va tal como lo publica el MCP. */
export function toOpenAiTool(tool: ToolInfo): OpenAiTool {
  return {
    type: 'function',
    function: { name: tool.name, description: tool.description, parameters: tool.inputSchema }
  };
}

interface ToolCallDelta {
  index?: number;
  function?: { name?: string; arguments?: string };
}

interface StreamEvent {
  choices?: {
    delta?: {
      content?: string | null;
      reasoning_content?: string | null;
      reasoning?: string | null;
      tool_calls?: ToolCallDelta[];
    };
  }[];
}

/** Llamadas a tools que llegan troceadas por `index`, hasta poder emitirlas completas. */
export class ToolCallAssembler {
  private readonly calls = new Map<number, { name: string; args: string }>();

  add(deltas: readonly ToolCallDelta[]): void {
    deltas.forEach((delta, position) => {
      const index = delta.index ?? position;
      const call = this.calls.get(index) ?? { name: '', args: '' };
      call.name += delta.function?.name ?? '';
      call.args += delta.function?.arguments ?? '';
      this.calls.set(index, call);
    });
  }

  /** Las llamadas completas, en orden; argumentos que no son JSON válido quedan como `{}`. */
  complete(): NonNullable<ChatChunk['toolCalls']> {
    return [...this.calls.entries()]
      .sort(([a], [b]) => a - b)
      .filter(([, call]) => call.name)
      .map(([, call]) => ({ name: call.name, arguments: parseArguments(call.args) }));
  }
}

function parseArguments(raw: string): Record<string, unknown> {
  if (!raw.trim()) {
    return {};
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

/** Fragmento de un evento SSE → fragmento del dominio; `null` si no trae texto ni razonamiento. */
export function toChunk(event: StreamEvent): ChatChunk | null {
  const delta = event.choices?.[0]?.delta;
  const content = delta?.content;
  const thinking = delta?.reasoning_content ?? delta?.reasoning;

  if (!content && !thinking) {
    return null;
  }
  return { ...(content ? { content } : {}), ...(thinking ? { thinking } : {}) };
}

/** Los datos (`data: …`) de cada evento SSE de una respuesta, hasta `[DONE]`. */
async function* sseData(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    for (;;) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });

      const lines = buffer.split('\n');
      // Sin salto de línea final, la última línea está a medias: espera al resto,
      // salvo que la respuesta haya terminado.
      const rest = lines.pop() ?? '';
      if (done) {
        lines.push(rest);
        buffer = '';
      } else {
        buffer = rest;
      }

      for (const raw of lines) {
        const line = raw.replace(/\r$/, '');
        if (!line.startsWith('data:')) {
          continue;
        }
        const data = line.slice(5).trim();
        if (data === '[DONE]') {
          return;
        }
        if (data) {
          yield data;
        }
      }

      if (done) {
        return;
      }
    }
  } finally {
    // Cortar la lectura libera la conexión si el consumidor se detiene antes.
    await reader.cancel().catch(() => undefined);
  }
}

@Injectable()
export class OpenAiChatRepository extends LlmRepository {
  private readonly settings = inject(OPENAI_SETTINGS);
  private readonly fetchFn = inject(ASSISTANT_FETCH);

  async *chat(request: ChatRequest, signal?: AbortSignal): AsyncGenerator<ChatChunk> {
    if (signal?.aborted) {
      return;
    }

    const { url, apiKey } = this.settings();
    const base = this.baseUrl(url);

    try {
      const response = await this.fetchFn(`${base}/chat/completions`, {
        method: 'POST',
        headers: { ...this.headers(base, apiKey), 'Content-Type': 'application/json' },
        body: JSON.stringify(this.body(request)),
        signal
      });
      await this.assertOk(response);

      if (!response.body) {
        throw new AssistantError(
          'openai-error',
          'El servidor OpenAI-compatible no ha enviado la respuesta en streaming.'
        );
      }

      const toolCalls = new ToolCallAssembler();
      for await (const data of sseData(response.body)) {
        const event = this.parseEvent(data);
        const deltaCalls = event.choices?.[0]?.delta?.tool_calls;
        if (deltaCalls?.length) {
          toolCalls.add(deltaCalls);
        }
        const chunk = toChunk(event);
        if (chunk) {
          yield chunk;
        }
      }

      const complete = toolCalls.complete();
      if (complete.length) {
        yield { toolCalls: complete };
      }
    } catch (error) {
      // Cancelar corta la lectura con un AbortError: es lo pedido, no un fallo.
      if (signal?.aborted || isAbortError(error)) {
        return;
      }
      throw classifyOpenAiError(error, url);
    }
  }

  async listModels(): Promise<LlmModel[]> {
    const { url, apiKey } = this.settings();
    const base = this.baseUrl(url);

    try {
      const response = await this.fetchFn(`${base}/models`, { headers: this.headers(base, apiKey) });
      await this.assertOk(response);

      const body = (await response.json()) as { data?: { id?: unknown }[] };
      // El servidor no declara capacidades: se da por hecho que sabe usar tools.
      return (body.data ?? [])
        .map(model => model.id)
        .filter((id): id is string => typeof id === 'string' && id.length > 0)
        .sort((a, b) => a.localeCompare(b))
        .map(name => ({ name, capabilities: ['tools'] }));
    } catch (error) {
      throw classifyOpenAiError(error, url);
    }
  }

  // ── Privado ──────────────────────────────────────────────────────────────

  private body(request: ChatRequest): Record<string, unknown> {
    return {
      model: request.model.name,
      messages: toOpenAiMessages(request.messages),
      stream: true,
      // `num_ctx` es de Ollama: aquí la ventana la fija el servidor.
      max_tokens: request.maxTokens,
      // Algunos servidores rechazan `tools: []`.
      ...(request.tools.length ? { tools: request.tools.map(toOpenAiTool) } : {})
    };
  }

  private headers(base: string, apiKey: string): Record<string, string> {
    const key = apiKey.trim();
    return {
      ...(key ? { Authorization: `Bearer ${key}` } : {}),
      // La API de Claude solo admite peticiones desde un navegador que lo pida
      // así, y su listado de modelos exige la versión. Otros servidores
      // rechazarían en CORS unas cabeceras que no esperan.
      ...(new URL(base).hostname === 'api.anthropic.com'
        ? {
            'anthropic-dangerous-direct-browser-access': 'true',
            'anthropic-version': '2023-06-01'
          }
        : {})
    };
  }

  private parseEvent(data: string): StreamEvent {
    try {
      return JSON.parse(data) as StreamEvent;
    } catch {
      throw new AssistantError(
        'openai-error',
        `El servidor OpenAI-compatible ha enviado un fragmento ilegible: ${data.slice(0, 120)}`
      );
    }
  }

  private async assertOk(response: Response): Promise<void> {
    if (response.ok) {
      return;
    }
    throw new OpenAiHttpError(response.status, await this.errorMessage(response));
  }

  /** Mensaje del cuerpo de error (`{ error: { message } }`), o el estado si no hay. */
  private async errorMessage(response: Response): Promise<string> {
    const text = await response.text().catch(() => '');
    try {
      const body = JSON.parse(text) as { error?: { message?: string } | string; message?: string };
      const error = body.error;
      const message = typeof error === 'string' ? error : (error?.message ?? body.message);
      if (message) {
        return message;
      }
    } catch {
      // No es JSON: se usa el texto tal cual.
    }
    return text.trim().slice(0, 200) || response.statusText || 'sin detalle';
  }

  /** URL base validada y sin barras finales. */
  private baseUrl(url: string): string {
    const trimmed = url.trim();
    if (!trimmed) {
      throw new AssistantError('openai-error', 'No hay URL del servidor OpenAI-compatible configurada.');
    }
    if (!isHttpUrl(trimmed)) {
      throw new AssistantError(
        'openai-error',
        `La URL del servidor OpenAI-compatible no es válida: "${url}". Debe empezar por ` +
          'http:// o https://, p. ej. http://192.168.1.10:1234/v1.'
      );
    }
    return trimmed.replace(/\/+$/, '');
  }
}
