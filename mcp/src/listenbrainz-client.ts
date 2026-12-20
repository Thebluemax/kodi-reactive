// ==========================================================================
// kodi-reactive-mcp — Cliente ListenBrainz (Node)
// ==========================================================================
// Equivalente en Node de ListenBrainzHttpRepository del front, pero con
// ESCRITURAS: aquí también se crean playlists y se marcan favoritos, lo que
// exige el token de usuario de ListenBrainz por la cabecera `Authorization:
// Token <token>`.
//
// Contrato de este único punto de contacto:
//   - GET para lecturas (públicas, sin token).
//   - POST para escrituras (token obligatorio) y para alguna lectura por lote.
//   - `User-Agent` identificable en TODA petición, como pide la API.
//   - Throttle a 1 petición/segundo, respetando `X-RateLimit-Reset-In`.
//   - 204 No Content -> `null` (la estadística aún no está calculada), para
//     distinguirlo de "calculada y vacía".
//   - Las escrituras sin token fallan nombrando `LISTENBRAINZ_TOKEN`, sin
//     llegar a emitir ninguna petición HTTP.
// ==========================================================================

import type { ListenBrainzConfig } from './config.js';
import type { FetchFn } from './kodi-client.js';

/** Intervalo mínimo entre peticiones: la API admite como mucho 1 por segundo. */
export const DEFAULT_MIN_INTERVAL_MS = 1_000;
/** Tiempo de espera por defecto de una petición a ListenBrainz. */
export const DEFAULT_TIMEOUT_MS = 10_000;

/** Valor de búsqueda; `undefined` se omite de la query. */
type QueryValue = string | number | undefined;

/** Opciones de una petición a la API. */
export interface RequestOptions {
  readonly method: 'GET' | 'POST';
  /** Ruta que empieza por `/1/...`. */
  readonly path: string;
  readonly query?: Record<string, QueryValue>;
  readonly body?: unknown;
  /** `true` => exige y envía el token (escrituras). Por defecto `false`. */
  readonly auth?: boolean;
}

export interface ListenBrainzClientDeps {
  /** `fetch` a usar. Por defecto el global de Node (>=18). */
  readonly fetchFn?: FetchFn;
  /** Tiempo máximo de espera por petición, en ms. Por defecto 10 s. */
  readonly timeoutMs?: number;
  /** Intervalo mínimo entre peticiones, en ms. Por defecto 1000. */
  readonly minIntervalMs?: number;
  /** Espera inyectable (tests). Por defecto, un `setTimeout`. */
  readonly sleep?: (ms: number) => Promise<void>;
  /** Reloj inyectable (tests). Por defecto `Date.now`. */
  readonly now?: () => number;
}

/** Error de una petición a ListenBrainz, con el estado HTTP cuando lo hay. */
export class ListenBrainzError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = 'ListenBrainzError';
  }
}

export class ListenBrainzClient {
  private readonly apiUrl: string;
  private readonly token?: string;
  private readonly userAgent: string;
  private readonly fetchFn: FetchFn;
  private readonly timeoutMs: number;
  private readonly minIntervalMs: number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly now: () => number;

  /** Momento (ms) a partir del cual se permite la siguiente petición. */
  private nextAllowedAt = 0;
  /** Serializa el throttle: cada petición espera a la anterior. */
  private gate: Promise<void> = Promise.resolve();

  constructor(config: ListenBrainzConfig, deps: ListenBrainzClientDeps = {}) {
    this.apiUrl = config.apiUrl.replace(/\/+$/, '');
    this.token = config.token;
    this.userAgent = config.userAgent;
    this.fetchFn = deps.fetchFn ?? fetch;
    this.timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.minIntervalMs = deps.minIntervalMs ?? DEFAULT_MIN_INTERVAL_MS;
    this.sleep = deps.sleep ?? defaultSleep;
    this.now = deps.now ?? Date.now;
  }

  /** `true` si hay token configurado (hay escrituras disponibles). */
  hasToken(): boolean {
    return this.token !== undefined && this.token !== '';
  }

  /**
   * Lectura pública. Devuelve el cuerpo parseado, o `null` si la API responde
   * 204 No Content (p.ej. una estadística aún no calculada).
   */
  get<T>(path: string, query?: Record<string, QueryValue>): Promise<T | null> {
    return this.request<T>({ method: 'GET', path, query });
  }

  /** Escritura: exige token. Devuelve el cuerpo parseado o `null` (204). */
  post<T>(path: string, body?: unknown): Promise<T | null> {
    return this.request<T>({ method: 'POST', path, body, auth: true });
  }

  /**
   * Punto único por el que pasa toda petición. Aplica el guard de token (antes
   * de tocar la red), el throttle y la lectura del error de la API.
   */
  async request<T>(options: RequestOptions): Promise<T | null> {
    const needsToken = options.auth === true;
    if (needsToken && !this.hasToken()) {
      // Sin token no se emite NADA: se falla nombrando la variable que falta.
      throw new ListenBrainzError(
        `Esta operación de ListenBrainz requiere un token de usuario. ` +
          `Configura la variable de entorno LISTENBRAINZ_TOKEN para habilitar ` +
          `las escrituras (crear/editar playlists, marcar favoritos).`
      );
    }

    await this.throttle();

    const url = this.buildUrl(options.path, options.query);
    const headers: Record<string, string> = {
      'User-Agent': this.userAgent,
      Accept: 'application/json'
    };
    if (needsToken) {
      headers['Authorization'] = `Token ${this.token}`;
    }
    let body: string | undefined;
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(options.body);
    }

    let response: Response;
    try {
      response = await this.fetchFn(url, {
        method: options.method,
        headers,
        body,
        signal: AbortSignal.timeout(this.timeoutMs)
      });
    } catch (error) {
      if (isTimeout(error)) {
        throw new ListenBrainzError(
          `La petición ${options.method} ${options.path} a ListenBrainz superó ` +
            `el tiempo de espera (${this.timeoutMs} ms)`
        );
      }
      throw new ListenBrainzError(
        `No se pudo contactar con ListenBrainz para ${options.path}: ` +
          describeCause(error)
      );
    }

    this.honorRateLimit(response);

    if (response.status === 204) {
      return null;
    }

    if (!response.ok) {
      throw await this.toError(response, options);
    }

    try {
      return (await response.json()) as T;
    } catch {
      throw new ListenBrainzError(
        `La respuesta de ListenBrainz a ${options.path} no es JSON válido`,
        response.status
      );
    }
  }

  /** Construye la URL absoluta con los parámetros de búsqueda definidos. */
  private buildUrl(path: string, query?: Record<string, QueryValue>): string {
    const url = new URL(`${this.apiUrl}${path}`);
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined) {
          url.searchParams.set(key, String(value));
        }
      }
    }
    return url.toString();
  }

  /**
   * Garantiza el intervalo mínimo entre peticiones, serializando las llamadas.
   * Respeta el reloj inyectable para poder verificarlo en tests sin esperar.
   */
  private throttle(): Promise<void> {
    const run = this.gate.then(async () => {
      const wait = this.nextAllowedAt - this.now();
      if (wait > 0) {
        await this.sleep(wait);
      }
      this.nextAllowedAt = this.now() + this.minIntervalMs;
    });
    // La puerta no debe quedar rechazada aunque una petición falle.
    this.gate = run.catch(() => undefined);
    return run;
  }

  /**
   * Si la API dice que no quedan peticiones en la ventana, adelanta el próximo
   * hueco permitido hasta que la ventana se reinicie (`X-RateLimit-Reset-In`,
   * en segundos).
   */
  private honorRateLimit(response: Response): void {
    const remaining = response.headers.get('X-RateLimit-Remaining');
    const resetIn = response.headers.get('X-RateLimit-Reset-In');
    if (remaining === '0' && resetIn !== null) {
      const seconds = Number(resetIn);
      if (Number.isFinite(seconds) && seconds > 0) {
        this.nextAllowedAt = this.now() + seconds * 1_000;
      }
    }
  }

  /** Traduce una respuesta de error a un `ListenBrainzError` legible. */
  private async toError(
    response: Response,
    options: RequestOptions
  ): Promise<ListenBrainzError> {
    const detail = await readErrorDetail(response);
    const where = `${options.method} ${options.path}`;

    if (response.status === 401 || response.status === 403) {
      return new ListenBrainzError(
        `ListenBrainz rechazó la autenticación en ${where} (HTTP ` +
          `${response.status}). Revisa LISTENBRAINZ_TOKEN.${detail}`,
        response.status
      );
    }
    if (response.status === 429) {
      return new ListenBrainzError(
        `ListenBrainz devolvió "límite de peticiones excedido" en ${where} ` +
          `(HTTP 429). Reduce el ritmo e inténtalo de nuevo.${detail}`,
        response.status
      );
    }
    return new ListenBrainzError(
      `ListenBrainz respondió HTTP ${response.status} a ${where}.${detail}`,
      response.status
    );
  }
}

/** Lee el mensaje de error del cuerpo (la API suele mandar `{ error, code }`). */
async function readErrorDetail(response: Response): Promise<string> {
  try {
    const text = await response.text();
    if (!text) {
      return '';
    }
    try {
      const parsed = JSON.parse(text) as { error?: unknown };
      if (typeof parsed.error === 'string' && parsed.error) {
        return ` ${parsed.error}`;
      }
    } catch {
      // No era JSON: devolvemos el texto crudo, acotado.
    }
    return ` ${text.slice(0, 200)}`;
  } catch {
    return '';
  }
}

/** Espera por defecto: un `setTimeout` envuelto en promesa. */
function defaultSleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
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
