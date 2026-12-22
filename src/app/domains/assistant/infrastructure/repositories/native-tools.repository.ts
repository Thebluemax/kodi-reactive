// ==========================================================================
// INFRASTRUCTURE - Native Tools Repository
// ==========================================================================
// Las tools de Kodi ejecutadas por la propia app, contra el mismo Kodi al que
// está conectada. Sin sesión que abrir ni cerrar.
// ==========================================================================

import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { KodiRpcService } from '@shared/services/kodi-rpc.service';
import { ToolInfo } from '../../domain/entities/tool-info.entity';
import { ToolExecution } from '../../domain/entities/tool-result.entity';
import { ToolsRepository } from '../../domain/repositories/tools.repository';
import { LIBRARY_READ_TOOLS } from '../native-tools/library-read.tools';
import { KodiPort, NativeTool, validateArgs } from '../native-tools/native-tool';
import { PLAYBACK_TOOLS } from '../native-tools/playback.tools';
import { QUEUE_TOOLS } from '../native-tools/queue.tools';

const NATIVE_TOOLS: readonly NativeTool[] = [
  ...PLAYBACK_TOOLS,
  ...LIBRARY_READ_TOOLS,
  ...QUEUE_TOOLS
];

function abortError(): DOMException {
  return new DOMException('La llamada a la tool se canceló.', 'AbortError');
}

/** Espera la respuesta de Kodi; cancelar la señal aborta la petición HTTP. */
function settle<T>(request: () => Observable<T>, signal?: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    // Cancelado: no se envían las órdenes que quedaban.
    if (signal?.aborted) {
      reject(abortError());
      return;
    }
    const onAbort = () => {
      subscription.unsubscribe();
      reject(abortError());
    };
    const done = () => signal?.removeEventListener('abort', onAbort);
    const subscription = request().subscribe({
      next: value => {
        done();
        resolve(value);
      },
      error: (error: unknown) => {
        done();
        reject(error);
      }
    });
    if (!subscription.closed) {
      signal?.addEventListener('abort', onAbort, { once: true });
    }
  });
}

@Injectable()
export class NativeToolsRepository extends ToolsRepository {
  private readonly rpc = inject(KodiRpcService);

  async listTools(): Promise<ToolInfo[]> {
    return NATIVE_TOOLS.map(({ name, description, inputSchema }) => ({
      name,
      description,
      inputSchema
    }));
  }

  /** `true` si la tool se ejecuta en la app. */
  has(name: string): boolean {
    return NATIVE_TOOLS.some(tool => tool.name === name);
  }

  async callTool(
    name: string,
    args: Readonly<Record<string, unknown>>,
    signal?: AbortSignal
  ): Promise<ToolExecution> {
    const tool = NATIVE_TOOLS.find(candidate => candidate.name === name);
    if (!tool) {
      return { content: `La herramienta "${name}" no existe.`, isError: true };
    }

    const kodi: KodiPort = {
      query: <T>(method: string, params?: Record<string, unknown> | unknown[]) =>
        settle(() => this.rpc.query<T>(method as `${string}.${string}`, params), signal),
      command: (method, params) =>
        settle(() => this.rpc.command(method as `${string}.${string}`, params), signal)
    };

    try {
      const data = await tool.run(kodi, validateArgs(tool.inputSchema, args));
      return { content: typeof data === 'string' ? data : JSON.stringify(data), isError: false };
    } catch (error) {
      if (signal?.aborted) {
        throw abortError();
      }
      // Argumentos inválidos o rechazo de Kodi: es un resultado para el modelo.
      const message = (error as { message?: string })?.message ?? String(error);
      return { content: message, isError: true };
    }
  }

  async close(): Promise<void> {
    // No hay sesión.
  }
}
