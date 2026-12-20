// ==========================================================================
// TEST FIXTURE - Tools que ofrece hoy el servidor MCP
// ==========================================================================
// Tabla escrita a mano, independiente de `tool-groups.ts`: si alguien cambia la
// asignación (o el servidor gana una tool) sin pensarlo, los specs lo detectan.
// Solo la importan los specs.
// ==========================================================================

import { ToolGroupId } from '../rules/tool-groups';

export const EXPECTED_GROUPS: Readonly<Record<Exclude<ToolGroupId, 'other'>, readonly string[]>> = {
  playback: [
    'kodi_ping', 'kodi_playback_status', 'kodi_play_pause', 'kodi_stop',
    'kodi_next', 'kodi_previous', 'kodi_set_volume', 'kodi_set_mute'
  ],
  library: [
    'kodi_list_songs', 'kodi_list_albums', 'kodi_list_artists', 'kodi_list_audio_genres',
    'kodi_list_movies', 'kodi_list_tvshows', 'kodi_list_seasons', 'kodi_list_episodes',
    'kodi_list_video_genres'
  ],
  queue: [
    'kodi_play', 'kodi_play_songs', 'kodi_playlist_add', 'kodi_playlist_clear',
    'kodi_playlist_remove'
  ],
  remote: [
    'kodi_remote_up', 'kodi_remote_down', 'kodi_remote_left', 'kodi_remote_right',
    'kodi_remote_select', 'kodi_remote_back', 'kodi_remote_home',
    'kodi_remote_context_menu', 'kodi_remote_info'
  ],
  'kodi-favourites': [
    'kodi_list_favourites', 'kodi_favourite_current', 'kodi_unfavourite_current'
  ],
  maintenance: [
    'kodi_scan_audio_library', 'kodi_scan_video_library',
    'kodi_clean_audio_library', 'kodi_clean_video_library'
  ],
  'listenbrainz-read': [
    'listenbrainz_top_artists', 'listenbrainz_top_releases', 'listenbrainz_top_recordings',
    'listenbrainz_listening_activity', 'listenbrainz_listens', 'listenbrainz_user_playlists',
    'listenbrainz_playlists_created_for', 'listenbrainz_get_playlist',
    'listenbrainz_list_loves', 'listenbrainz_feedback_for_recordings'
  ],
  'listenbrainz-write': [
    'listenbrainz_create_playlist', 'listenbrainz_playlist_add_items',
    'listenbrainz_playlist_remove_items', 'listenbrainz_delete_playlist',
    'listenbrainz_set_feedback'
  ]
};

/** Las tools que SON sensibles: las que borran o escriben fuera de Kodi. */
export const EXPECTED_SENSITIVE: readonly string[] = [
  'kodi_scan_audio_library', 'kodi_scan_video_library',
  'kodi_clean_audio_library', 'kodi_clean_video_library',
  'kodi_playlist_clear', 'kodi_playlist_remove',
  'listenbrainz_create_playlist', 'listenbrainz_playlist_add_items',
  'listenbrainz_playlist_remove_items', 'listenbrainz_delete_playlist',
  'listenbrainz_set_feedback'
];

/** Las 53 tools, en una sola lista. */
export const ALL_KNOWN_TOOLS: readonly string[] = Object.keys(EXPECTED_GROUPS).reduce(
  (all, group) => all.concat(EXPECTED_GROUPS[group as keyof typeof EXPECTED_GROUPS]),
  [] as string[]
);
