// ==========================================================================
// TESTING - Repositorios falsos del asistente
// ==========================================================================
// Implementan las interfaces del dominio con respuestas guionizadas. Sin
// `fakeAsync`: el proyecto es zoneless y `zone.js/testing` no está cargado.
// ==========================================================================

import { ChatChunk, ChatRequest } from '../../domain/entities/chat.entity';
import { LlmModel } from '../../domain/entities/llm-model.entity';
import { ToolInfo } from '../../domain/entities/tool-info.entity';
import { ToolExecution } from '../../domain/entities/tool-result.entity';
import { LlmRepository } from '../../domain/repositories/llm.repository';
import { ToolsRepository } from '../../domain/repositories/tools.repository';

export const TOOLS_MODEL: LlmModel = { name: 'qwen3:8b', capabilities: ['tools', 'thinking'] };

/** Una respuesta del modelo: los fragmentos que emite, o una función que los produce. */
export type ScriptedReply =
  | readonly ChatChunk[]
  | ((request: ChatRequest, signal?: AbortSignal) => AsyncIterable<ChatChunk>);

export class FakeLlmRepository extends LlmRepository {
  readonly requests: ChatRequest[] = [];
  models: LlmModel[] = [TOOLS_MODEL];
  listModelsError: unknown = null;

  private replies: ScriptedReply[] = [];

  /** Encola las respuestas, una por llamada a `chat`. */
  script(...replies: ScriptedReply[]): this {
    this.replies.push(...replies);
    return this;
  }

  chat(request: ChatRequest, signal?: AbortSignal): AsyncIterable<ChatChunk> {
    this.requests.push(request);
    const reply = this.replies.shift();
    if (!reply) {
      throw new Error('FakeLlmRepository: no quedan respuestas guionizadas.');
    }
    if (typeof reply === 'function') {
      return reply(request, signal);
    }
    return (async function* () {
      for (const chunk of reply) {
        yield chunk;
      }
    })();
  }

  async listModels(): Promise<LlmModel[]> {
    if (this.listModelsError) {
      throw this.listModelsError;
    }
    return this.models;
  }
}

export type ToolHandler = (
  args: Readonly<Record<string, unknown>>,
  signal?: AbortSignal
) => ToolExecution | Promise<ToolExecution>;

export class FakeToolsRepository extends ToolsRepository {
  readonly calls: { name: string; args: Readonly<Record<string, unknown>> }[] = [];
  closed = 0;
  tools: ToolInfo[] = [];
  listToolsError: unknown = null;

  private handlers = new Map<string, ToolHandler>();

  constructor(toolNames: readonly string[] = []) {
    super();
    this.tools = toolNames.map(name => tool(name));
  }

  /** Cómo responde una tool; sin handler, devuelve «ok». */
  on(name: string, handler: ToolHandler): this {
    this.handlers.set(name, handler);
    return this;
  }

  async listTools(): Promise<ToolInfo[]> {
    if (this.listToolsError) {
      throw this.listToolsError;
    }
    return this.tools;
  }

  async callTool(
    name: string,
    args: Readonly<Record<string, unknown>>,
    signal?: AbortSignal
  ): Promise<ToolExecution> {
    this.calls.push({ name, args });
    const handler = this.handlers.get(name);
    return handler ? handler(args, signal) : { content: 'ok', isError: false };
  }

  async close(): Promise<void> {
    this.closed += 1;
  }
}

export function tool(name: string): ToolInfo {
  return { name, description: `Tool ${name}`, inputSchema: { type: 'object', properties: {} } };
}

/** Respuesta del modelo que pide ejecutar tools. */
export function askTools(
  ...calls: readonly { name: string; arguments?: Record<string, unknown> }[]
): ChatChunk[] {
  return [{ toolCalls: calls.map(call => ({ name: call.name, arguments: call.arguments ?? {} })) }];
}

/** Respuesta del modelo que contesta con texto. */
export function say(...parts: readonly string[]): ChatChunk[] {
  return parts.map(content => ({ content }));
}

/** Promesa resoluble desde fuera, para sincronizar los tests sin temporizadores. */
export function deferred<T = void>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
} {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(res => (resolve = res));
  return { promise, resolve };
}
