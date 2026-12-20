// ==========================================================================
// kodi-reactive-mcp — CORS para clientes MCP en el navegador
// ==========================================================================
// Un navegador solo deja que una página lea la respuesta de otro origen si el
// servidor lo autoriza. Este módulo admite, y solo a petición, los orígenes que
// el operador liste en `MCP_CORS_ORIGINS`. Nunca `*`: el endpoint controla
// Kodi y una cuenta de ListenBrainz.
// ==========================================================================

import cors from 'cors';
import type { RequestHandler } from 'express';

/** Variable de entorno con la lista de orígenes permitidos. */
export const CORS_ORIGINS_ENV = 'MCP_CORS_ORIGINS';

/** Esquema y autoridad, sin ruta, consulta ni fragmento. */
const ORIGIN_SHAPE = /^[a-z][a-z0-9+.-]*:\/\/[^/?#\s]+$/i;

function invalid(value: string, reason: string): Error {
  return new Error(
    `La variable de entorno ${CORS_ORIGINS_ENV} contiene un valor no válido ` +
      `("${value}"): ${reason}. Lista orígenes concretos, separados por comas ` +
      'y sin ruta, p. ej. http://localhost:4200,http://192.168.1.10:8080.'
  );
}

/**
 * Normaliza un valor de la lista a un origen (esquema + host + puerto no
 * estándar, en minúsculas), que es exactamente lo que el navegador envía en la
 * cabecera `Origin`. Lanza si no es un origen.
 */
function toOrigin(value: string): string {
  if (value.includes('*')) {
    throw invalid(
      value,
      'no se admiten comodines; un origen abierto dejaría que cualquier ' +
        'página controle Kodi desde un navegador'
    );
  }
  if (!ORIGIN_SHAPE.test(value)) {
    throw invalid(value, 'debe ser un origen (esquema, host y puerto opcional) sin ruta');
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw invalid(value, 'no es una URL');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw invalid(value, 'solo se admiten los esquemas http y https');
  }
  if (url.username !== '' || url.password !== '') {
    throw invalid(value, 'un origen no lleva usuario ni contraseña');
  }
  return url.origin;
}

/**
 * Lee la lista de orígenes permitidos. Una variable ausente o vacía da una lista
 * vacía (CORS desactivado). Lanza, nombrando la variable, ante `*` o cualquier
 * valor que no sea un origen. Los duplicados se descartan.
 */
export function parseCorsOrigins(raw: string | undefined): string[] {
  if (raw === undefined) {
    return [];
  }
  const origins = new Set<string>();
  for (const item of raw.split(',')) {
    const value = item.trim();
    if (value !== '') {
      origins.add(toOrigin(value));
    }
  }
  return [...origins];
}

/** Métodos que usa el transporte Streamable HTTP de MCP. */
export const CORS_ALLOWED_METHODS = ['GET', 'POST', 'DELETE', 'OPTIONS'] as const;

/**
 * Cabeceras que un cliente MCP del navegador envía: el token, el cuerpo JSON y
 * las del propio protocolo (sesión, versión y reanudación del flujo SSE).
 */
export const CORS_ALLOWED_HEADERS = [
  'Authorization',
  'Content-Type',
  'Mcp-Session-Id',
  'Mcp-Protocol-Version',
  'Last-Event-ID'
] as const;

/**
 * Cabeceras de respuesta que la página puede leer. Sin `Mcp-Session-Id`
 * expuesta, el navegador la oculta y el cliente MCP no puede continuar la
 * sesión que acaba de abrir.
 */
export const CORS_EXPOSED_HEADERS = ['Mcp-Session-Id'] as const;

/** Segundos que el navegador puede recordar un preflight (evita repetirlo). */
const PREFLIGHT_MAX_AGE_SECONDS = 600;

/**
 * Middleware de CORS para los orígenes dados. Debe montarse ANTES de la
 * autenticación: el preflight no lleva token y un `401` también necesita las
 * cabeceras para que la página pueda leerlo en lugar de ver un fallo de red.
 *
 * Para un origen no listado (o una petición sin cabecera `Origin`) no añade
 * ninguna cabecera de CORS, ni siquiera en un preflight: no se autoriza el
 * origen, ni los métodos, ni las cabeceras. Refleja el origen exacto, nunca `*`.
 */
export function corsMiddleware(origins: readonly string[]): RequestHandler {
  const allowed = new Set(origins);

  const handler = cors({
    origin: (origin, callback) =>
      callback(null, origin !== undefined && allowed.has(origin) ? origin : false),
    methods: [...CORS_ALLOWED_METHODS],
    allowedHeaders: [...CORS_ALLOWED_HEADERS],
    exposedHeaders: [...CORS_EXPOSED_HEADERS],
    maxAge: PREFLIGHT_MAX_AGE_SECONDS,
    optionsSuccessStatus: 204
  });

  return (req, res, next) => {
    // La respuesta depende del origen: una caché no debe servir la de un
    // origen permitido a otro que no lo es. Va también en las no permitidas.
    res.vary('Origin');
    handler(req, res, next);
  };
}
