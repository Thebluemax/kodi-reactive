// ==========================================================================
// DOMAIN RULES - Sensitive Tools
// ==========================================================================
// Una tool sensible no se ejecuta sin que el usuario la confirme. La guarda
// `confirm: true` de las limpiezas del servidor MCP NO protege frente a un
// modelo, que puede rellenarla solo: la confirmación tiene que estar en la app.
//
// Son sensibles las que borran o tienen efecto fuera de Kodi:
// - mantenimiento de la biblioteca (escanear y limpiar),
// - vaciar o quitar elementos de la cola,
// - cualquier escritura en ListenBrainz,
// - y toda tool que no esté clasificada (fallo seguro).
//
// NO lo son las lecturas ni el control de la reproducción, ni `kodi_play_songs`
// (vacía la cola por defecto, pero es el uso principal) ni los favoritos de Kodi.
// ==========================================================================

import { ToolGroupId, groupOf } from './tool-groups';

const SENSITIVE_GROUPS: readonly ToolGroupId[] = [
  'maintenance',
  'listenbrainz-write',
  'other'
];

const SENSITIVE_QUEUE_TOOLS: readonly string[] = [
  'kodi_playlist_clear',
  'kodi_playlist_remove'
];

/** `true` si todas las tools del grupo piden confirmación (para avisarlo al activarlo). */
export function isSensitiveGroup(id: ToolGroupId): boolean {
  return SENSITIVE_GROUPS.includes(id);
}

export function isSensitive(toolName: string): boolean {
  return (
    SENSITIVE_GROUPS.includes(groupOf(toolName)) ||
    SENSITIVE_QUEUE_TOOLS.includes(toolName)
  );
}
