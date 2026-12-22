// ==========================================================================
// kodi-reactive-mcp — Tools de playlists de ListenBrainz
// ==========================================================================
// Consulta (sin token) y gestión (con token) de playlists JSPF:
//   - Consulta: listar las playlists de un usuario, las creadas para él y
//     obtener una por su MBID.
//   - Gestión: crear, añadir items, quitar items por índice y borrar.
// Las grabaciones se identifican por recording MBID; en JSPF van como la URL
// de MusicBrainz dentro de `track.identifier`.
// ==========================================================================

import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import type { ListenBrainzClient } from '../../listenbrainz-client.js';
import { run, resolveUser } from './result.js';
import {
  compactPlaylist,
  compactPlaylists
} from '../../../../src/app/shared/utils/listenbrainz-compact.js';

/** Prefijo de la URL de una grabación en MusicBrainz (identifier de JSPF). */
const RECORDING_PREFIX = 'https://musicbrainz.org/recording/';
/** Extensión JSPF de ListenBrainz donde vive el flag de visibilidad. */
const PLAYLIST_EXTENSION = 'https://musicbrainz.org/doc/jspf#playlist';

/** Construye un objeto JSPF con título, visibilidad y grabaciones. */
export function buildJspf(options: {
  title?: string;
  recordingMbids?: string[];
  isPublic?: boolean;
}): Record<string, unknown> {
  const playlist: Record<string, unknown> = {};
  if (options.title !== undefined) {
    playlist['title'] = options.title;
  }
  if (options.isPublic !== undefined) {
    playlist['extension'] = {
      [PLAYLIST_EXTENSION]: { public: options.isPublic }
    };
  }
  if (options.recordingMbids && options.recordingMbids.length > 0) {
    playlist['track'] = options.recordingMbids.map(mbid => ({
      identifier: `${RECORDING_PREFIX}${mbid}`
    }));
  }
  return { playlist };
}

// -- Consulta (sin token) --------------------------------------------------

export async function userPlaylists(
  lb: ListenBrainzClient,
  user: string,
  count?: number,
  offset?: number
): Promise<unknown> {
  return lb.get(`/1/user/${encodeURIComponent(user)}/playlists`, {
    count,
    offset
  });
}

export async function playlistsCreatedFor(
  lb: ListenBrainzClient,
  user: string,
  count?: number,
  offset?: number
): Promise<unknown> {
  return lb.get(`/1/user/${encodeURIComponent(user)}/playlists/createdfor`, {
    count,
    offset
  });
}

export async function getPlaylist(
  lb: ListenBrainzClient,
  mbid: string,
  fetchMetadata?: boolean
): Promise<unknown> {
  return lb.get(`/1/playlist/${encodeURIComponent(mbid)}`, {
    fetch_metadata: fetchMetadata === undefined ? undefined : String(fetchMetadata)
  });
}

// -- Gestión (con token) ---------------------------------------------------

/** Crea una playlist y devuelve el MBID que asigna ListenBrainz. */
export async function createPlaylist(
  lb: ListenBrainzClient,
  title: string,
  recordingMbids?: string[],
  isPublic = true
): Promise<unknown> {
  return lb.post('/1/playlist/create', buildJspf({ title, recordingMbids, isPublic }));
}

/** Añade grabaciones al final de una playlist (o en `offset` si se indica). */
export async function addToPlaylist(
  lb: ListenBrainzClient,
  mbid: string,
  recordingMbids: string[],
  offset?: number
): Promise<unknown> {
  const path =
    offset === undefined
      ? `/1/playlist/${encodeURIComponent(mbid)}/item/add`
      : `/1/playlist/${encodeURIComponent(mbid)}/item/add/${offset}`;
  return lb.post(path, buildJspf({ recordingMbids }));
}

/** Quita `count` items a partir de la posición `index` (0-based). */
export async function removeFromPlaylist(
  lb: ListenBrainzClient,
  mbid: string,
  index: number,
  count = 1
): Promise<unknown> {
  const result = await lb.post(
    `/1/playlist/${encodeURIComponent(mbid)}/item/delete`,
    { index, count }
  );
  return result ?? 'Items quitados de la playlist.';
}

/** Borra una playlist entera. */
export async function deletePlaylist(
  lb: ListenBrainzClient,
  mbid: string
): Promise<unknown> {
  const result = await lb.post(`/1/playlist/${encodeURIComponent(mbid)}/delete`);
  return result ?? 'Playlist borrada.';
}

/** Registra las tools de playlists en el servidor MCP. */
export function registerPlaylistTools(
  server: McpServer,
  lb: ListenBrainzClient,
  defaultUser?: string
): void {
  const userArg = z
    .string()
    .optional()
    .describe('Usuario de ListenBrainz; si se omite, usa LISTENBRAINZ_USER.');
  const mbidArg = z.string().describe('MBID de la playlist.');
  const recordingsArg = z
    .array(z.string())
    .min(1)
    .describe('Lista de recording MBID de MusicBrainz.');

  // -- Consulta --
  server.registerTool(
    'listenbrainz_user_playlists',
    {
      description: 'Lista las playlists de un usuario de ListenBrainz.',
      inputSchema: {
        user: userArg,
        count: z.number().int().min(1).max(100).optional(),
        offset: z.number().int().min(0).optional()
      }
    },
    ({ user, count, offset }) =>
      run(async () =>
        compactPlaylists(
          (await userPlaylists(lb, resolveUser(user, defaultUser), count, offset)) as object
        )
      )
  );

  server.registerTool(
    'listenbrainz_playlists_created_for',
    {
      description: 'Lista las playlists creadas para un usuario (recomendaciones).',
      inputSchema: {
        user: userArg,
        count: z.number().int().min(1).max(100).optional(),
        offset: z.number().int().min(0).optional()
      }
    },
    ({ user, count, offset }) =>
      run(async () =>
        compactPlaylists(
          (await playlistsCreatedFor(lb, resolveUser(user, defaultUser), count, offset)) as object
        )
      )
  );

  server.registerTool(
    'listenbrainz_get_playlist',
    {
      description: 'Obtiene una playlist por su MBID, con sus grabaciones.',
      inputSchema: {
        playlist_mbid: mbidArg,
        fetch_metadata: z
          .boolean()
          .optional()
          .describe('Si false, no resuelve los metadatos de cada grabación.')
      }
    },
    ({ playlist_mbid, fetch_metadata }) =>
      run(async () =>
        compactPlaylist((await getPlaylist(lb, playlist_mbid, fetch_metadata)) as object)
      )
  );

  // -- Gestión (token) --
  server.registerTool(
    'listenbrainz_create_playlist',
    {
      description:
        'Crea una playlist (requiere LISTENBRAINZ_TOKEN). Devuelve su MBID. ' +
        'Opcionalmente la puebla con grabaciones por su recording MBID.',
      inputSchema: {
        title: z.string().min(1).describe('Título de la playlist.'),
        recording_mbids: z
          .array(z.string())
          .optional()
          .describe('Grabaciones iniciales (recording MBID).'),
        public: z
          .boolean()
          .optional()
          .describe('Visibilidad; por defecto pública (true).')
      }
    },
    ({ title, recording_mbids, public: isPublic }) =>
      run(() => createPlaylist(lb, title, recording_mbids, isPublic ?? true))
  );

  server.registerTool(
    'listenbrainz_playlist_add_items',
    {
      description:
        'Añade grabaciones a una playlist (requiere LISTENBRAINZ_TOKEN). ' +
        'Por defecto al final; con `offset`, en esa posición.',
      inputSchema: {
        playlist_mbid: mbidArg,
        recording_mbids: recordingsArg,
        offset: z.number().int().min(0).optional()
      }
    },
    ({ playlist_mbid, recording_mbids, offset }) =>
      run(() => addToPlaylist(lb, playlist_mbid, recording_mbids, offset))
  );

  server.registerTool(
    'listenbrainz_playlist_remove_items',
    {
      description:
        'Quita items de una playlist por posición (requiere LISTENBRAINZ_TOKEN).',
      inputSchema: {
        playlist_mbid: mbidArg,
        index: z.number().int().min(0).describe('Posición del primer item (0-based).'),
        count: z.number().int().min(1).optional().describe('Cuántos quitar (def. 1).')
      }
    },
    ({ playlist_mbid, index, count }) =>
      run(() => removeFromPlaylist(lb, playlist_mbid, index, count ?? 1))
  );

  server.registerTool(
    'listenbrainz_delete_playlist',
    {
      description: 'Borra una playlist entera (requiere LISTENBRAINZ_TOKEN).',
      inputSchema: { playlist_mbid: mbidArg }
    },
    ({ playlist_mbid }) => run(() => deletePlaylist(lb, playlist_mbid))
  );
}
