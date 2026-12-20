// ==========================================================================
// kodi-reactive-mcp — Resultado de tool y utilidades de ListenBrainz
// ==========================================================================
// Helper compartido por las tools de ListenBrainz (estadísticas, playlists,
// favoritos): envuelve una acción y traduce un fallo a resultado de error MCP,
// igual que hacen las tools de Kodi.
// ==========================================================================

import { ListenBrainzError } from '../../listenbrainz-client.js';

/** Envuelve una acción de tool: serializa el resultado o reporta el error. */
export async function run(
  work: () => Promise<unknown>
): Promise<{ content: { type: 'text'; text: string }[]; isError?: boolean }> {
  try {
    const data = await work();
    const text = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
    return { content: [{ type: 'text', text }] };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { content: [{ type: 'text', text: message }], isError: true };
  }
}

/**
 * Resuelve el usuario de una consulta: el argumento explícito, o el usuario
 * por defecto configurado. Lanza si no hay ninguno, nombrando la variable.
 */
export function resolveUser(user?: string, fallback?: string): string {
  const resolved = user?.trim() || fallback?.trim();
  if (!resolved) {
    throw new ListenBrainzError(
      'No se indicó un usuario y no hay LISTENBRAINZ_USER configurado por ' +
        'defecto. Pasa el nombre de usuario de ListenBrainz en la tool.'
    );
  }
  return resolved;
}
