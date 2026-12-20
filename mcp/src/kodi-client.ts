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

export interface KodiClientDeps {
  /** `fetch` a usar. Por defecto el global de Node (>=18). */
  readonly fetchFn?: FetchFn;
}

export class KodiClient {
  private readonly url: string;
  private readonly authHeader?: string;
  private readonly fetchFn: FetchFn;

  /**
   * Contador único para todas las peticiones del cliente, como en el front:
   * evita que dos llamadas compartan identificador.
   */
  private requestId = 1;

  constructor(config: KodiConfig, deps: KodiClientDeps = {}) {
    this.url = config.url;
    this.authHeader = buildAuthHeader(config.user, config.pass);
    this.fetchFn = deps.fetchFn ?? fetch;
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

    const response = await this.fetchFn(`${this.url}${options.urlSuffix ?? ''}`, {
      method: 'POST',
      headers,
      body
    });

    if (!response.ok) {
      throw new Error(
        `El webserver de Kodi respondió HTTP ${response.status} a ${method}`
      );
    }

    return (await response.json()) as KodiEnvelope<T>;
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
