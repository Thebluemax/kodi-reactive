// ==========================================================================
// kodi-reactive-mcp — Tools de cola y reproducción de items
// ==========================================================================
// Reproducir items de biblioteca (Player.Open) y gestionar la playlist de
// Kodi (Playlist.Add/Clear/Remove). `kodi_play_songs` compone el flujo típico
// para "lanzar una lista": vaciar la cola, añadir canciones y abrirla.
// Lógica en funciones puras sobre KodiClient; el registro al final.
// ==========================================================================

import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import { Methods } from '../../../src/app/shared/enums/methods.js';
import type { KodiClient } from '../kodi-client.js';

/** Playlist de audio de Kodi. */
export const AUDIO_PLAYLIST = 0;
/** Playlist de vídeo de Kodi. */
export const VIDEO_PLAYLIST = 1;

/** Un item reproducible/encolable identificado por una de sus claves. */
export interface KodiItem {
  songid?: number;
  albumid?: number;
  artistid?: number;
  movieid?: number;
  episodeid?: number;
  playlistid?: number;
  file?: string;
}

const ITEM_KEYS: (keyof KodiItem)[] = [
  'songid',
  'albumid',
  'artistid',
  'movieid',
  'episodeid',
  'playlistid',
  'file'
];

/** Valida que el item traiga exactamente una clave y la devuelve limpia. */
export function buildItem(item: KodiItem): KodiItem {
  const present = ITEM_KEYS.filter(key => item[key] !== undefined);
  if (present.length !== 1) {
    throw new Error(
      `Indica exactamente un item a reproducir (uno de: ${ITEM_KEYS.join(
        ', '
      )}); recibidos: ${present.length}.`
    );
  }
  const key = present[0];
  return { [key]: item[key] } as KodiItem;
}

/** Reproduce un item de biblioteca (Player.Open). */
export async function playItem(kodi: KodiClient, item: KodiItem): Promise<string> {
  await kodi.command(Methods.PlayerOpen, { item: buildItem(item) });
  return 'Reproduciendo el item solicitado.';
}

/** Añade items a una playlist (Playlist.Add). */
export async function playlistAdd(
  kodi: KodiClient,
  playlistid: number,
  items: KodiItem[]
): Promise<void> {
  await kodi.command(Methods.PlaylistAdd, {
    playlistid,
    item: items.map(buildItem)
  });
}

/** Vacía una playlist (Playlist.Clear). */
export async function playlistClear(
  kodi: KodiClient,
  playlistid: number
): Promise<void> {
  await kodi.command(Methods.PlaylistClear, { playlistid });
}

/** Quita un item de una playlist por su posición (Playlist.Remove). */
export async function playlistRemove(
  kodi: KodiClient,
  playlistid: number,
  position: number
): Promise<void> {
  await kodi.command(Methods.PlaylistRemove, { playlistid, position });
}

/**
 * Lanza una lista de canciones: vacía la playlist de audio (salvo que se
 * pida lo contrario), añade las canciones y abre la playlist. Es el flujo
 * directo para, p.ej., reproducir las canciones de género Pop obtenidas con
 * `kodi_list_songs`.
 */
export async function playSongs(
  kodi: KodiClient,
  songids: number[],
  options: { clear?: boolean } = {}
): Promise<string> {
  if (songids.length === 0) {
    return 'No se indicó ninguna canción.';
  }
  if (options.clear !== false) {
    await playlistClear(kodi, AUDIO_PLAYLIST);
  }
  await playlistAdd(
    kodi,
    AUDIO_PLAYLIST,
    songids.map(songid => ({ songid }))
  );
  await kodi.command(Methods.PlayerOpen, {
    item: { playlistid: AUDIO_PLAYLIST }
  });
  return `Reproduciendo ${songids.length} canción(es) desde la cola.`;
}

// -- Registro -------------------------------------------------------------

/** Envuelve una acción de tool: traduce un fallo a resultado de error MCP. */
async function run(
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

/** Shape zod de un item reproducible: exactamente una clave (se valida en buildItem). */
const ITEM_SHAPE = {
  songid: z.number().int().optional(),
  albumid: z.number().int().optional(),
  artistid: z.number().int().optional(),
  movieid: z.number().int().optional(),
  episodeid: z.number().int().optional(),
  playlistid: z.number().int().optional(),
  file: z.string().optional()
};

/** Registra las tools de cola y reproducción de items en el servidor MCP. */
export function registerQueueTools(server: McpServer, kodi: KodiClient): void {
  server.registerTool(
    'kodi_play',
    {
      description:
        'Reproduce un item de la biblioteca de inmediato (Player.Open). ' +
        'Indica exactamente uno: songid, albumid, artistid, movieid, ' +
        'episodeid, playlistid o file.',
      inputSchema: ITEM_SHAPE
    },
    item => run(() => playItem(kodi, item))
  );

  server.registerTool(
    'kodi_play_songs',
    {
      description:
        'Lanza una lista de canciones: vacía la cola de audio (salvo ' +
        'clear=false), añade las canciones (songids, p.ej. las de género ' +
        'Pop de kodi_list_songs) y empieza a reproducirlas.',
      inputSchema: {
        songids: z.array(z.number().int()).min(1),
        clear: z.boolean().optional()
      }
    },
    ({ songids, clear }) => run(() => playSongs(kodi, songids, { clear }))
  );

  server.registerTool(
    'kodi_playlist_add',
    {
      description:
        'Añade canciones y/o álbumes a una playlist (Playlist.Add; ' +
        'playlistid 0=audio, 1=vídeo).',
      inputSchema: {
        playlistid: z.number().int().optional(),
        songids: z.array(z.number().int()).optional(),
        albumids: z.array(z.number().int()).optional()
      }
    },
    ({ playlistid, songids, albumids }) =>
      run(() => {
        const items: KodiItem[] = [
          ...(songids ?? []).map(songid => ({ songid })),
          ...(albumids ?? []).map(albumid => ({ albumid }))
        ];
        if (items.length === 0) {
          throw new Error('Indica al menos un songid o albumid.');
        }
        return playlistAdd(kodi, playlistid ?? AUDIO_PLAYLIST, items).then(
          () => `Añadidos ${items.length} item(s) a la cola.`
        );
      })
  );

  server.registerTool(
    'kodi_playlist_clear',
    {
      description: 'Vacía una playlist (Playlist.Clear; 0=audio, 1=vídeo).',
      inputSchema: { playlistid: z.number().int().optional() }
    },
    ({ playlistid }) =>
      run(() =>
        playlistClear(kodi, playlistid ?? AUDIO_PLAYLIST).then(
          () => 'Cola vaciada.'
        )
      )
  );

  server.registerTool(
    'kodi_playlist_remove',
    {
      description:
        'Quita un item de una playlist por su posición (0-based) ' +
        '(Playlist.Remove; playlistid 0=audio, 1=vídeo).',
      inputSchema: {
        position: z.number().int().min(0),
        playlistid: z.number().int().optional()
      }
    },
    ({ position, playlistid }) =>
      run(() =>
        playlistRemove(kodi, playlistid ?? AUDIO_PLAYLIST, position).then(
          () => `Quitado el item en la posición ${position}.`
        )
      )
  );
}
