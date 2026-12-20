// ==========================================================================
// kodi-reactive-mcp — CORS para clientes MCP en el navegador
// ==========================================================================
// Un navegador solo deja que una página lea la respuesta de otro origen si el
// servidor lo autoriza. Este módulo admite, y solo a petición, los orígenes que
// el operador liste en `MCP_CORS_ORIGINS`. Nunca `*`: el endpoint controla
// Kodi y una cuenta de ListenBrainz.
// ==========================================================================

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
