// ==========================================================================
// kodi-reactive-mcp — Configuración por entorno
// ==========================================================================
// Equivalente en Node de KodiConfigService del front: aquí no hay
// `window.location` ni `localStorage`, así que todo sale de variables de
// entorno. Las obligatorias (URL de Kodi y token del endpoint) abortan el
// arranque si faltan, nombrándose, en lugar de caer en un valor embebido.
// ==========================================================================

import { parseCorsOrigins } from './cors.js';

/** Conexión con el webserver JSON-RPC de Kodi. */
export interface KodiConfig {
  /** URL completa del endpoint JSON-RPC, p.ej. `http://192.168.1.10:8080/jsonrpc`. */
  readonly url: string;
  /** Usuario de la auth básica de Kodi, si la tiene. */
  readonly user?: string;
  /** Contraseña de la auth básica de Kodi, si la tiene. */
  readonly pass?: string;
}

/** Escucha y protección del propio servidor MCP. */
export interface ServerConfig {
  /** Interfaz de escucha. Por defecto loopback: no alcanzable desde la red. */
  readonly host: string;
  /** Puerto de escucha del endpoint MCP. */
  readonly port: number;
  /** Token exigido en cada conexión al endpoint MCP. */
  readonly token: string;
  /**
   * Orígenes de navegador admitidos (`MCP_CORS_ORIGINS`). Vacía o ausente =
   * sin CORS, el comportamiento de siempre.
   */
  readonly corsOrigins?: readonly string[];
}

/**
 * Conexión con la API de ListenBrainz. A diferencia de Kodi, el token es
 * OPCIONAL: sin él las tools de lectura (estadísticas, consultar playlists,
 * listar favoritos) siguen funcionando, y solo las de escritura se rechazan
 * nombrando `LISTENBRAINZ_TOKEN`.
 */
export interface ListenBrainzConfig {
  /** Raíz de la API, p.ej. `https://api.listenbrainz.org`. */
  readonly apiUrl: string;
  /** Usuario por defecto para las consultas; una tool puede sobrescribirlo. */
  readonly user?: string;
  /** Token de usuario de ListenBrainz, solo necesario para las escrituras. */
  readonly token?: string;
  /** `User-Agent` identificable que la API exige en cada petición. */
  readonly userAgent: string;
}

export interface Config {
  readonly kodi: KodiConfig;
  readonly server: ServerConfig;
  readonly listenBrainz: ListenBrainzConfig;
}

/** Interfaz de escucha por defecto: solo loopback. */
export const DEFAULT_MCP_HOST = '127.0.0.1';
/** Puerto por defecto del endpoint MCP. */
export const DEFAULT_MCP_PORT = 3000;
/** Raíz por defecto de la API de ListenBrainz (HTTPS obligatorio). */
export const DEFAULT_LISTENBRAINZ_API_URL = 'https://api.listenbrainz.org';
/**
 * `User-Agent` por defecto. La API pide algo identificable con un contacto;
 * el operador debería sobrescribirlo con `LISTENBRAINZ_USER_AGENT` añadiendo
 * su url/email de contacto.
 */
export const DEFAULT_LISTENBRAINZ_USER_AGENT = 'kodi-reactive-mcp/1.0.0';

type Env = Record<string, string | undefined>;

/** Lee una variable obligatoria o lanza nombrándola. */
function required(env: Env, name: string): string {
  const value = env[name];
  if (value === undefined || value.trim() === '') {
    throw new Error(
      `Falta la variable de entorno obligatoria ${name}. ` +
        'Configúrala antes de arrancar el servidor MCP.'
    );
  }
  return value;
}

/** Valida que una variable sea una URL, para fallar al arrancar y no al primer fetch. */
function assertUrl(value: string, name: string): void {
  try {
    // eslint-disable-next-line no-new
    new URL(value);
  } catch {
    throw new Error(
      `La variable de entorno ${name} no es una URL válida: "${value}".`
    );
  }
}

/** Lee un puerto de una variable, o devuelve el valor por defecto. */
function readPort(env: Env, name: string, fallback: number): number {
  const raw = env[name];
  if (raw === undefined || raw.trim() === '') {
    return fallback;
  }
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(
      `La variable ${name} no es un puerto válido (1-65535): "${raw}".`
    );
  }
  return port;
}

/**
 * Construye la configuración a partir del entorno. Lanza si falta alguna
 * variable obligatoria (`KODI_URL`, `MCP_TOKEN`), nombrándola.
 *
 * Se le puede pasar un entorno explícito (útil en tests); por defecto usa
 * `process.env`.
 */
export function loadConfig(env: Env = process.env): Config {
  const kodiUrl = required(env, 'KODI_URL');
  assertUrl(kodiUrl, 'KODI_URL');
  const token = required(env, 'MCP_TOKEN');

  const listenBrainzApiUrl =
    env['LISTENBRAINZ_API_URL']?.trim() || DEFAULT_LISTENBRAINZ_API_URL;
  assertUrl(listenBrainzApiUrl, 'LISTENBRAINZ_API_URL');

  return {
    kodi: {
      url: kodiUrl,
      user: env['KODI_USER'],
      pass: env['KODI_PASS']
    },
    server: {
      host: env['MCP_HOST']?.trim() || DEFAULT_MCP_HOST,
      port: readPort(env, 'MCP_PORT', DEFAULT_MCP_PORT),
      token,
      corsOrigins: parseCorsOrigins(env['MCP_CORS_ORIGINS'])
    },
    listenBrainz: {
      apiUrl: listenBrainzApiUrl,
      user: env['LISTENBRAINZ_USER']?.trim() || undefined,
      token: env['LISTENBRAINZ_TOKEN']?.trim() || undefined,
      userAgent:
        env['LISTENBRAINZ_USER_AGENT']?.trim() || DEFAULT_LISTENBRAINZ_USER_AGENT
    }
  };
}
