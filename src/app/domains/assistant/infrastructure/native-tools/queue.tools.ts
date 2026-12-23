// ==========================================================================
// INFRASTRUCTURE - Tools nativas de cola y reproducción de items
// ==========================================================================

import { Methods } from '@shared/enums/methods';
import { KodiPort, NativeTool, PropertySchema, ToolArgs, objectSchema } from './native-tool';

const AUDIO_PLAYLIST = 0;

const ITEM_KEYS = [
  'songid',
  'albumid',
  'artistid',
  'movieid',
  'episodeid',
  'playlistid',
  'file'
] as const;

/** Valida que el item traiga exactamente una clave y la devuelve limpia. */
function singleItem(args: ToolArgs): Record<string, unknown> {
  const present = ITEM_KEYS.filter(key => args[key] !== undefined);
  if (present.length !== 1) {
    throw new Error(
      `Indica exactamente un item a reproducir (uno de: ${ITEM_KEYS.join(', ')}); ` +
        `recibidos: ${present.length}.`
    );
  }
  return { [present[0]]: args[present[0]] };
}

function add(kodi: KodiPort, playlistid: number, item: Record<string, unknown>[]): Promise<void> {
  return kodi.command(Methods.PlaylistAdd, { playlistid, item });
}

const ID: PropertySchema = { type: 'integer' };
const IDS: PropertySchema = { type: 'array', items: ID };

export const QUEUE_TOOLS: readonly NativeTool[] = [
  {
    name: 'kodi_play',
    description:
      'Reproduce un item de la biblioteca de inmediato (Player.Open). ' +
      'Indica exactamente uno: songid, albumid, artistid, movieid, ' +
      'episodeid, playlistid o file.',
    inputSchema: objectSchema({
      songid: ID,
      albumid: ID,
      artistid: ID,
      movieid: ID,
      episodeid: ID,
      playlistid: ID,
      file: { type: 'string' }
    }),
    run: async (kodi, args) => {
      await kodi.command(Methods.PlayerOpen, { item: singleItem(args) });
      return 'Reproduciendo el item solicitado.';
    }
  },
  {
    name: 'kodi_play_songs',
    description:
      'Lanza una lista de canciones: vacía la cola de audio (salvo ' +
      'clear=false), añade las canciones (songids, p.ej. las de género ' +
      'Pop de kodi_list_songs) y empieza a reproducirlas.',
    inputSchema: objectSchema(
      { songids: { ...IDS, minItems: 1 }, clear: { type: 'boolean' } },
      ['songids']
    ),
    run: async (kodi, { songids, clear }) => {
      const ids = songids as number[];
      if (clear !== false) {
        await kodi.command(Methods.PlaylistClear, { playlistid: AUDIO_PLAYLIST });
      }
      await add(kodi, AUDIO_PLAYLIST, ids.map(songid => ({ songid })));
      await kodi.command(Methods.PlayerOpen, { item: { playlistid: AUDIO_PLAYLIST } });
      return `Reproduciendo ${ids.length} canción(es) desde la cola.`;
    }
  },
  {
    name: 'kodi_playlist_add',
    description:
      'Añade canciones y/o álbumes a una playlist (Playlist.Add; ' +
      'playlistid 0=audio, 1=vídeo).',
    inputSchema: objectSchema({ playlistid: ID, songids: IDS, albumids: IDS }),
    run: async (kodi, { playlistid, songids, albumids }) => {
      const items = [
        ...((songids ?? []) as number[]).map(songid => ({ songid })),
        ...((albumids ?? []) as number[]).map(albumid => ({ albumid }))
      ];
      if (items.length === 0) {
        throw new Error('Indica al menos un songid o albumid.');
      }
      await add(kodi, playlistid ?? AUDIO_PLAYLIST, items);
      return `Añadidos ${items.length} item(s) a la cola.`;
    }
  },
  {
    name: 'kodi_playlist_clear',
    description: 'Vacía una playlist (Playlist.Clear; 0=audio, 1=vídeo).',
    inputSchema: objectSchema({ playlistid: ID }),
    run: async (kodi, { playlistid }) => {
      await kodi.command(Methods.PlaylistClear, { playlistid: playlistid ?? AUDIO_PLAYLIST });
      return 'Cola vaciada.';
    }
  },
  {
    name: 'kodi_playlist_remove',
    description:
      'Quita un item de una playlist por su posición (0-based) ' +
      '(Playlist.Remove; playlistid 0=audio, 1=vídeo).',
    inputSchema: objectSchema({ position: { type: 'integer', minimum: 0 }, playlistid: ID }, [
      'position'
    ]),
    run: async (kodi, { position, playlistid }) => {
      await kodi.command(Methods.PlaylistRemove, {
        playlistid: playlistid ?? AUDIO_PLAYLIST,
        position
      });
      return `Quitado el item en la posición ${position}.`;
    }
  }
];
