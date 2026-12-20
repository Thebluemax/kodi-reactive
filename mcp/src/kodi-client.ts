// ==========================================================================
// kodi-reactive-mcp — Cliente Kodi JSON-RPC (Node)
// ==========================================================================
// Equivalente en Node de KodiRpcService del front. Mismo contrato: un único
// punto por el que pasan las peticiones, contador de `id` compartido y lectura
// del error que Kodi mete en el cuerpo con HTTP 200. Reutiliza la utilidad de
// envelope del front en lugar de reimplementarla.
// ==========================================================================

import {
  assertKodiOk,
  unwrapKodiResult,
  type KodiEnvelope
} from '../../src/app/shared/utils/kodi-envelope.js';
import type { KodiConfig } from './config.js';

/** Kodi admite parámetros por nombre y por posición (el mando usa la segunda). */
export type KodiParams = Record<string, unknown> | unknown[];

/** Opciones de una petición suelta. */
export interface KodiCallOptions {
  /** Sufijo que se añade a la URL. El mando lo usa (`?mediaplayer`). */
  readonly urlSuffix?: string;
}

/** Permite inyectar un `fetch` en los tests; por defecto usa el global. */
export type FetchFn = typeof fetch;

/** Tiempo de espera por defecto de una petición a Kodi. */
export const DEFAULT_TIMEOUT_MS = 10_000;

export interface KodiClientDeps {
  /** `fetch` a usar. Por defecto el global de Node (>=18). */
  readonly fetchFn?: FetchFn;
  /** Tiempo máximo de espera por petición, en ms. Por defecto 10 s. */
  readonly timeoutMs?: number;
}

export class KodiClient {
  private readonly url: string;
  private readonly authHeader?: string;
  private readonly fetchFn: FetchFn;
  private readonly timeoutMs: number;

  /**
   * Contador único para todas las peticiones del cliente, como en el front:
   * evita que dos llamadas compartan identificador.
   */
  private requestId = 1;

  constructor(config: KodiConfig, deps: KodiClientDeps = {}) {
    this.url = config.url;
    this.authHeader = buildAuthHeader(config.user, config.pass);
    this.fetchFn = deps.fetchFn ?? fetch;
    this.timeoutMs = resolveTimeout(deps.timeoutMs);
  }

  /** Petición cuyo resultado interesa. Lanza si Kodi lo rechaza. */
  async query<T>(
    method: string,
    params?: KodiParams,
    options: KodiCallOptions = {}
  ): Promise<T> {
    const response = await this.post<T>(method, params, options);
    return unwrapKodiResult(response, method);
  }

  /** Orden cuyo resultado no interesa, solo si fue bien. */
  async command(
    method: string,
    params?: KodiParams,
    options: KodiCallOptions = {}
  ): Promise<void> {
    const response = await this.post<unknown>(method, params, options);
    assertKodiOk(response, method);
  }

  private async post<T>(
    method: string,
    params: KodiParams | undefined,
    options: KodiCallOptions
  ): Promise<KodiEnvelope<T>> {
    const body = JSON.stringify({
      jsonrpc: '2.0',
      method,
      ...(params !== undefined ? { params } : {}),
      id: this.requestId++
    });

    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };
    if (this.authHeader) {
      headers['Authorization'] = this.authHeader;
    }

    const url = `${this.url}${options.urlSuffix ?? ''}`;

    let response: Response;
    try {
      response = await this.fetchFn(url, {
        method: 'POST',
        headers,
        body,
        // Un Kodi colgado no debe dejar la petición esperando indefinidamente:
        // en un servidor MCP que atiende a un agente, eso bloquearía.
        signal: AbortSignal.timeout(this.timeoutMs)
      });
    } catch (error) {
      if (isTimeout(error)) {
        throw new Error(
          `La petición ${method} a Kodi superó el tiempo de espera ` +
            `(${this.timeoutMs} ms)`
        );
      }
      throw new Error(
        `No se pudo contactar con el webserver de Kodi para ${method}: ` +
          describeCause(error)
      );
    }

    if (!response.ok) {
      throw new Error(
        `El webserver de Kodi respondió HTTP ${response.status} a ${method}`
      );
    }

    try {
      return (await response.json()) as KodiEnvelope<T>;
    } catch {
      throw new Error(
        `La respuesta de Kodi a ${method} no es JSON válido`
      );
    }
  }
}

/** Cabecera `Authorization: Basic` si hay credenciales; si no, ninguna. */
function buildAuthHeader(user?: string, pass?: string): string | undefined {
  if (!user) {
    return undefined;
  }
  const encoded = Buffer.from(`${user}:${pass ?? ''}`).toString('base64');
  return `Basic ${encoded}`;
}

/**
 * Resuelve el timeout: por defecto si no se da, o un entero positivo.
 *
 * `??` solo atraparía null/undefined; un 0, negativo o NaN colado haría que
 * `AbortSignal.timeout` abortara al instante o lanzara, con un mensaje de
 * error engañoso. Mejor fallar aquí, nombrando el parámetro.
 */
function resolveTimeout(value?: number): number {
  if (value === undefined) {
    return DEFAULT_TIMEOUT_MS;
  }
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(
      `timeoutMs debe ser un entero positivo de milisegundos: ${value}`
    );
  }
  return value;
}

/** `AbortSignal.timeout` aborta con una excepción de nombre `TimeoutError`. */
function isTimeout(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === 'TimeoutError' || error.name === 'AbortError')
  );
}

/** Texto breve de la causa de un fallo de red, sin volcar el stack. */
function describeCause(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
