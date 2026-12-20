// ==========================================================================
// DOMAIN RULES - Tool Groups
// ==========================================================================
// Un modelo de 8B se confunde con 53 tools y gasta su contexto en sus
// descripciones, así que solo se le ofrecen las de los grupos que el usuario
// tiene activos. Cada tool se asigna a un grupo por su nombre.
//
// FALLO SEGURO: una tool que no esté en ninguna lista va al grupo `other`, que no
// está activo por defecto y cuyas tools se tratan como sensibles (ver
// `sensitive-tools.ts`). Así, las tools que se añadan al servidor MCP más
// adelante no se ejecutan sin confirmar solo por haber olvidado clasificarlas.
// ==========================================================================

import { ToolInfo } from '../entities/tool-info.entity';

export type ToolGroupId =
  | 'playback'
  | 'library'
  | 'queue'
  | 'remote'
  | 'kodi-favourites'
  | 'maintenance'
  | 'listenbrainz-read'
  | 'listenbrainz-write'
  | 'other';

export interface ToolGroup {
  readonly id: ToolGroupId;
  readonly label: string;
  readonly description: string;
}

/** Los grupos, en el orden en que se muestran. */
export const TOOL_GROUPS: readonly ToolGroup[] = [
  { id: 'playback', label: 'Reproducción', description: 'Qué suena, pausa, siguiente, volumen.' },
  { id: 'library', label: 'Biblioteca', description: 'Buscar canciones, álbumes, artistas, películas y series.' },
  { id: 'queue', label: 'Cola', description: 'Reproducir elementos y gestionar la cola.' },
  { id: 'remote', label: 'Mando', description: 'Navegar por los menús de Kodi.' },
  { id: 'kodi-favourites', label: 'Favoritos de Kodi', description: 'Marcar y quitar lo que suena de los favoritos.' },
  { id: 'maintenance', label: 'Mantenimiento de la biblioteca', description: 'Escanear y limpiar la biblioteca de Kodi.' },
  { id: 'listenbrainz-read', label: 'ListenBrainz (lectura)', description: 'Estadísticas, historial, playlists y favoritos.' },
  { id: 'listenbrainz-write', label: 'ListenBrainz (escritura)', description: 'Crear y modificar playlists y marcar favoritos.' },
  { id: 'other', label: 'Otras', description: 'Herramientas sin clasificar.' }
];

/** Grupos activos la primera vez que se abre el asistente. */
export const DEFAULT_ACTIVE_GROUPS: readonly ToolGroupId[] = [
  'playback',
  'library',
  'queue'
];

// `kodi_ping` es de diagnóstico y no aporta nada al modelo, pero es inofensiva
// y va con el control de reproducción para no inventar un grupo solo para ella.
const GROUP_TOOLS: Readonly<Record<Exclude<ToolGroupId, 'other'>, readonly string[]>> = {
  playback: [
    'kodi_ping',
    'kodi_playback_status',
    'kodi_play_pause',
    'kodi_stop',
    'kodi_next',
    'kodi_previous',
    'kodi_set_volume',
    'kodi_set_mute'
  ],
  library: [
    'kodi_list_songs',
    'kodi_list_albums',
    'kodi_list_artists',
    'kodi_list_audio_genres',
    'kodi_list_movies',
    'kodi_list_tvshows',
    'kodi_list_seasons',
    'kodi_list_episodes',
    'kodi_list_video_genres'
  ],
  queue: [
    'kodi_play',
    'kodi_play_songs',
    'kodi_playlist_add',
    'kodi_playlist_clear',
    'kodi_playlist_remove'
  ],
  remote: [
    'kodi_remote_up',
    'kodi_remote_down',
    'kodi_remote_left',
    'kodi_remote_right',
    'kodi_remote_select',
    'kodi_remote_back',
    'kodi_remote_home',
    'kodi_remote_context_menu',
    'kodi_remote_info'
  ],
  'kodi-favourites': [
    'kodi_list_favourites',
    'kodi_favourite_current',
    'kodi_unfavourite_current'
  ],
  maintenance: [
    'kodi_scan_audio_library',
    'kodi_scan_video_library',
    'kodi_clean_audio_library',
    'kodi_clean_video_library'
  ],
  'listenbrainz-read': [
    'listenbrainz_top_artists',
    'listenbrainz_top_releases',
    'listenbrainz_top_recordings',
    'listenbrainz_listening_activity',
    'listenbrainz_listens',
    'listenbrainz_user_playlists',
    'listenbrainz_playlists_created_for',
    'listenbrainz_get_playlist',
    'listenbrainz_list_loves',
    'listenbrainz_feedback_for_recordings'
  ],
  'listenbrainz-write': [
    'listenbrainz_create_playlist',
    'listenbrainz_playlist_add_items',
    'listenbrainz_playlist_remove_items',
    'listenbrainz_delete_playlist',
    'listenbrainz_set_feedback'
  ]
};

// Sin `flatMap`: el `lib` del proyecto es es2018.
const GROUP_BY_TOOL: ReadonlyMap<string, ToolGroupId> = (() => {
  const byTool = new Map<string, ToolGroupId>();
  for (const [group, names] of Object.entries(GROUP_TOOLS) as [ToolGroupId, readonly string[]][]) {
    for (const name of names) {
      byTool.set(name, group);
    }
  }
  return byTool;
})();

/** Grupo de una tool; `other` si no está clasificada. */
export function groupOf(toolName: string): ToolGroupId {
  return GROUP_BY_TOOL.get(toolName) ?? 'other';
}

/** `true` si la tool pertenece a alguno de los grupos activos. */
export function isOffered(
  toolName: string,
  activeGroups: readonly ToolGroupId[]
): boolean {
  return activeGroups.includes(groupOf(toolName));
}

/** Las tools que se ofrecen al modelo: solo las de los grupos activos. */
export function offeredTools(
  tools: readonly ToolInfo[],
  activeGroups: readonly ToolGroupId[]
): ToolInfo[] {
  return tools.filter(tool => isOffered(tool.name, activeGroups));
}
