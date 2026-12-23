// ==========================================================================
// INFRASTRUCTURE - Native Tools Repository
// ==========================================================================
// Las tools ejecutadas por la propia app: las de Kodi contra el mismo Kodi al
// que está conectada y las de ListenBrainz contra su API pública. Sin sesión
// que abrir ni cerrar.
// ==========================================================================

import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, firstValueFrom, map, timeout } from 'rxjs';

import { ListenBrainzConfigService } from '@domains/listenbrainz';
import { KodiRpcService } from '@shared/services/kodi-rpc.service';
import { ToolInfo } from '../../domain/entities/tool-info.entity';
import { ToolExecution } from '../../domain/entities/tool-result.entity';
import { ToolsRepository } from '../../domain/repositories/tools.repository';
import { FAVOURITES_TOOLS } from '../native-tools/favourites.tools';
import { LIBRARY_READ_TOOLS } from '../native-tools/library-read.tools';
import { LISTENBRAINZ_TOOLS, ListenBrainzPort } from '../native-tools/listenbrainz.tools';
import { KodiPort, NativeTool, validateArgs } from '../native-tools/native-tool';
import { PLAYBACK_TOOLS } from '../native-tools/playback.tools';
import { QUEUE_TOOLS } from '../native-tools/queue.tools';

const KODI_TOOLS: readonly NativeTool[] = [
  ...PLAYBACK_TOOLS,
  ...LIBRARY_READ_TOOLS,
  ...QUEUE_TOOLS,
  ...FAVOURITES_TOOLS
];

const NATIVE_TOOLS = [...KODI_TOOLS, ...LISTENBRAINZ_TOOLS];

const LISTENBRAINZ_TIMEOUT_MS = 20_000;

/** Fallo de ListenBrainz, dicho de forma que el usuario sepa qué hacer. */
function listenBrainzError(error: unknown): Error {
  // Estado 0: la petición no llegó a completarse.
  if (!(error instanceof HttpErrorResponse) || error.status === 0) {
    return new Error('No se pudo contactar con ListenBrainz (tardó demasiado o no hay red).');
  }
  if (error.status === 401 || error.status === 403) {
    return new Error('ListenBrainz rechazó la autenticación. Revisa el token en Ajustes.');
  }
  if (error.status === 429) {
    return new Error('ListenBrainz: límite de peticiones superado. Inténtalo más tarde.');
  }
  const detail = (error.error as { error?: string } | null)?.error ?? '';
  return new Error(`ListenBrainz respondió HTTP ${error.status}. ${detail}`.trim());
}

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
  private readonly http = inject(HttpClient);
  private readonly listenBrainz = inject(ListenBrainzConfigService);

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
    const kodiTool = KODI_TOOLS.find(candidate => candidate.name === name);
    const listenBrainzTool = LISTENBRAINZ_TOOLS.find(candidate => candidate.name === name);
    const tool = kodiTool ?? listenBrainzTool;
    if (!tool) {
      return { content: `La herramienta "${name}" no existe.`, isError: true };
    }

    try {
      const valid = validateArgs(tool.inputSchema, args);
      const data = kodiTool
        ? await kodiTool.run(this.kodiPort(signal), valid)
        : await listenBrainzTool!.run(this.listenBrainzPort(signal), valid);
      return { content: typeof data === 'string' ? data : JSON.stringify(data), isError: false };
    } catch (error) {
      if (signal?.aborted) {
        throw abortError();
      }
      // Argumentos inválidos o rechazo del servicio: es un resultado para el modelo.
      const message = (error as { message?: string })?.message ?? String(error);
      return { content: message, isError: true };
    }
  }

  async close(): Promise<void> {
    // No hay sesión.
  }

  private kodiPort(signal?: AbortSignal): KodiPort {
    return {
      query: <T>(method: string, params?: Record<string, unknown> | unknown[]) =>
        settle(() => this.rpc.query<T>(method as `${string}.${string}`, params), signal),
      command: (method, params) =>
        settle(() => this.rpc.command(method as `${string}.${string}`, params), signal)
    };
  }

  private listenBrainzPort(signal?: AbortSignal): ListenBrainzPort {
    const send = async <T>(request: () => Observable<T>): Promise<T> => {
      try {
        return await settle(() => request().pipe(timeout(LISTENBRAINZ_TIMEOUT_MS)), signal);
      } catch (error) {
        throw signal?.aborted ? error : listenBrainzError(error);
      }
    };
    const url = (path: string) => `${this.listenBrainz.baseUrl()}${path}`;

    return {
      defaultUser: this.listenBrainz.username(),
      get: <T>(path: string, query: Record<string, string | number | undefined> = {}) => {
        const params: Record<string, string | number> = {};
        for (const [key, value] of Object.entries(query)) {
          if (value !== undefined) {
            params[key] = value;
          }
        }
        return send(() =>
          this.http
            .get<T>(url(path), { params, observe: 'response' })
            .pipe(map(response => (response.status === 204 ? null : response.body)))
        );
      },
      post: async <T>(path: string, body?: unknown) => {
        const token = this.listenBrainz.token();
        if (!token) {
          throw new Error(
            'Esta operación necesita tu token de usuario de ListenBrainz. Ponlo en Ajustes.'
          );
        }
        return send(() =>
          this.http.post<T>(url(path), body ?? null, {
            headers: { Authorization: `Token ${token}` }
          })
        );
      }
    };
  }
}
