// Puerto de Kodi falso para los specs de las tools nativas.

import { KodiPort, NativeTool, validateArgs } from './native-tool';

export class FakeKodi implements KodiPort {
  readonly calls: [string, unknown?][] = [];

  constructor(private readonly replies: Record<string, unknown> = {}) {}

  async query<T>(method: string, params?: unknown): Promise<T> {
    this.record(method, params);
    return this.replies[method] as T;
  }

  async command(method: string, params?: unknown): Promise<void> {
    this.record(method, params);
  }

  private record(method: string, params: unknown): void {
    this.calls.push(params === undefined ? [method] : [method, params]);
  }
}

/** Ejecuta una tool como lo hace el repositorio: validando antes. */
export async function runTool(
  tools: readonly NativeTool[],
  name: string,
  kodi: KodiPort,
  args: Record<string, unknown> = {}
): Promise<unknown> {
  const tool = tools.find(candidate => candidate.name === name)!;
  return tool.run(kodi, validateArgs(tool.inputSchema, args));
}
