// ==========================================================================
// INFRASTRUCTURE - Tools nativas de ListenBrainz
// ==========================================================================
// Las 15 tools del servidor MCP contra la API pública, que admite llamadas
// desde el navegador. Las lecturas solo piden un usuario; las escrituras, el
// token de los ajustes. Ninguna envía escuchas.
// ==========================================================================

import {
  STATS_NOT_COMPUTED,
  compactActivity,
  compactFeedback,
  compactListens,
  compactLoves,
  compactPlaylist,
  compactPlaylists,
  compactTopArtists,
  compactTopRecordings,
  compactTopReleases,
  statsRange
} from '@shared/utils/listenbrainz-compact';
import { NativeTool, PropertySchema, ToolArgs, objectSchema } from './native-tool';

type Query = Record<string, string | number | undefined>;

/** Lo único que una tool necesita de ListenBrainz. */
export interface ListenBrainzPort {
  /** Usuario de los ajustes; cadena vacía si no hay. */
  readonly defaultUser: string;
  /** `null` = 204, sin datos todavía. */
  get<T>(path: string, query?: Query): Promise<T | null>;
  /** Escritura: falla sin token antes de tocar la red. */
  post<T>(path: string, body?: unknown): Promise<T | null>;
}

type Tool = NativeTool<ListenBrainzPort>;

const RECORDING_PREFIX = 'https://musicbrainz.org/recording/';
const PLAYLIST_EXTENSION = 'https://musicbrainz.org/doc/jspf#playlist';
const SCORES: Record<string, number> = { love: 1, hate: -1, clear: 0 };
const MAX_RECORDINGS_PER_LOOKUP = 75;
const MBID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function userOf(lb: ListenBrainzPort, args: ToolArgs): string {
  const user = (args['user'] as string | undefined)?.trim() || lb.defaultUser;
  if (!user) {
    throw new Error(
      'No se indicó un usuario y no hay ninguno de ListenBrainz en Ajustes. ' +
        'Pasa el nombre de usuario en la tool.'
    );
  }
  return encodeURIComponent(user);
}

/** El MBID va en la ruta: algo que no lo sea podría apuntar a otra operación. */
function playlistPath(args: ToolArgs, suffix = ''): string {
  const mbid = args['playlist_mbid'] as string;
  if (!MBID.test(mbid)) {
    throw new Error(`"${mbid}" no es un MBID de playlist. Obtenlo con las tools de playlists.`);
  }
  return `/playlist/${mbid}${suffix}`;
}

function jspfTracks(mbids: readonly string[]) {
  return mbids.map(mbid => ({ identifier: `${RECORDING_PREFIX}${mbid}` }));
}

const USER: PropertySchema = {
  type: 'string',
  description: 'Solo para consultar a OTRA persona. Para el usuario propio, no lo indiques.'
};
const COUNT: PropertySchema = { type: 'integer', minimum: 1, maximum: 100 };
const OFFSET: PropertySchema = { type: 'integer', minimum: 0 };
const PLAYLIST_MBID: PropertySchema = { type: 'string', description: 'MBID de la playlist.' };
const RECORDINGS: PropertySchema = {
  type: 'array',
  items: { type: 'string' },
  minItems: 1,
  description: 'Lista de recording MBID de MusicBrainz.'
};
const RANGE: PropertySchema = {
  type: 'string',
  enum: ['this_week', 'this_month', 'this_year', 'week', 'month', 'year', 'all_time'],
  description:
    'Periodo. En curso: this_week, this_month, this_year. Anterior ya cerrado: week, month, year (year = el año pasado). all_time = todo. No hay otros años.'
};

const YEAR: PropertySchema = {
  type: 'integer',
  description: 'Año concreto que pidan (p. ej. 2025). Ponlo en vez de range.'
};

function stat(
  name: string,
  description: string,
  path: string,
  compact: (payload: Record<string, any>) => unknown,
  withCount = true
): Tool {
  return {
    name,
    description,
    inputSchema: objectSchema(
      {
        user: USER,
        range: RANGE,
        year: YEAR,
        ...(withCount
          ? { count: { ...COUNT, description: 'Número máximo de resultados.' } }
          : {})
      }
    ),
    run: async (lb, args) => {
      const range = statsRange(args['range'], args['year'], new Date());
      const response = await lb.get<{ payload: Record<string, any> }>(
        `/stats/user/${userOf(lb, args)}/${path}`,
        { range, count: args['count'] }
      );
      return response ? compact(response.payload) : STATS_NOT_COMPUTED;
    }
  };
}

function playlists(name: string, description: string, suffix: string): Tool {
  return {
    name,
    description,
    inputSchema: objectSchema({ user: USER, count: COUNT, offset: OFFSET }),
    run: async (lb, args) =>
      compactPlaylists(
        (await lb.get<Record<string, any>>(`/user/${userOf(lb, args)}/playlists${suffix}`, {
          count: args['count'],
          offset: args['offset']
        })) ?? {}
      )
  };
}

export const LISTENBRAINZ_TOOLS: readonly Tool[] = [
  stat(
    'listenbrainz_top_artists',
    'Artistas más escuchados por un usuario en un rango.',
    'artists',
    compactTopArtists
  ),
  stat(
    'listenbrainz_top_releases',
    'Álbumes (releases) más escuchados por un usuario en un rango.',
    'releases',
    compactTopReleases
  ),
  stat(
    'listenbrainz_top_recordings',
    'Canciones más escuchadas en un rango. Úsala para saber qué se ha escuchado.',
    'recordings',
    compactTopRecordings
  ),
  stat(
    'listenbrainz_listening_activity',
    'Cuántas escuchas hubo en cada periodo: solo números, no dice qué se escuchó.',
    'listening-activity',
    compactActivity,
    false
  ),
  {
    name: 'listenbrainz_listens',
    description:
      'Historial de escuchas de un usuario. Para paginar hacia atrás, pasa ' +
      '`max_ts` (el timestamp de la escucha más antigua ya recibida).',
    inputSchema: objectSchema({
      user: USER,
      count: COUNT,
      max_ts: {
        type: 'integer',
        minimum: 1,
        description: 'Timestamp Unix: devuelve escuchas anteriores a este.'
      }
    }),
    run: async (lb, args) => {
      const response = await lb.get<{ payload: Record<string, any> }>(
        `/user/${userOf(lb, args)}/listens`,
        { count: args['count'], max_ts: args['max_ts'] }
      );
      return compactListens(response?.payload ?? {});
    }
  },
  playlists(
    'listenbrainz_user_playlists',
    'Lista las playlists de un usuario de ListenBrainz.',
    ''
  ),
  playlists(
    'listenbrainz_playlists_created_for',
    'Lista las playlists de recomendaciones creadas para ti. Se llama sin argumentos.',
    '/createdfor'
  ),
  {
    name: 'listenbrainz_get_playlist',
    description: 'Obtiene una playlist por su MBID, con sus grabaciones.',
    inputSchema: objectSchema(
      {
        playlist_mbid: PLAYLIST_MBID,
        fetch_metadata: {
          type: 'boolean',
          description: 'Si false, no resuelve los metadatos de cada grabación.'
        }
      },
      ['playlist_mbid']
    ),
    run: async (lb, args) =>
      compactPlaylist(
        (await lb.get<Record<string, any>>(playlistPath(args), {
          fetch_metadata:
            args['fetch_metadata'] === undefined ? undefined : String(args['fetch_metadata'])
        })) ?? {}
      )
  },
  {
    name: 'listenbrainz_list_loves',
    description: 'Lista las grabaciones con love de un usuario (o con hate si score=-1).',
    inputSchema: objectSchema({
      user: USER,
      score: {
        type: 'integer',
        minimum: -1,
        maximum: 1,
        description: '1=loves (por defecto), -1=hates.'
      },
      count: COUNT,
      offset: OFFSET
    }),
    run: async (lb, args) =>
      compactLoves(
        (await lb.get<Record<string, any>>(`/feedback/user/${userOf(lb, args)}/get-feedback`, {
          score: args['score'] === -1 ? -1 : 1,
          count: args['count'],
          offset: args['offset'],
          metadata: 'true'
        })) ?? {}
      )
  },
  {
    name: 'listenbrainz_feedback_for_recordings',
    description:
      'Devuelve el feedback (score) de un usuario para una lista de ' +
      `grabaciones (máximo ${MAX_RECORDINGS_PER_LOOKUP} por consulta).`,
    inputSchema: objectSchema({ user: USER, recording_mbids: RECORDINGS }, ['recording_mbids']),
    run: async (lb, args) => {
      const mbids = args['recording_mbids'] as string[];
      if (mbids.length > MAX_RECORDINGS_PER_LOOKUP) {
        throw new Error(
          `Demasiadas grabaciones (${mbids.length}); el máximo por consulta es ` +
            `${MAX_RECORDINGS_PER_LOOKUP}. Divídelas en lotes.`
        );
      }
      return compactFeedback(
        (await lb.get<Record<string, any>>(
          `/feedback/user/${userOf(lb, args)}/get-feedback-for-recordings`,
          { recording_mbids: mbids.join(',') }
        )) ?? {}
      );
    }
  },
  {
    name: 'listenbrainz_create_playlist',
    description:
      'Crea una playlist (requiere el token de ListenBrainz). Devuelve su MBID. ' +
      'Opcionalmente la puebla con grabaciones por su recording MBID.',
    inputSchema: objectSchema(
      {
        title: { type: 'string', description: 'Título de la playlist.' },
        recording_mbids: {
          type: 'array',
          items: { type: 'string' },
          description: 'Grabaciones iniciales (recording MBID).'
        },
        public: { type: 'boolean', description: 'Visibilidad; por defecto pública (true).' }
      },
      ['title']
    ),
    run: (lb, args) => {
      const title = (args['title'] as string).trim();
      if (!title) {
        throw new Error('El título de la playlist no puede estar vacío.');
      }
      const mbids = (args['recording_mbids'] ?? []) as string[];
      return lb.post('/playlist/create', {
        playlist: {
          title,
          extension: { [PLAYLIST_EXTENSION]: { public: args['public'] ?? true } },
          ...(mbids.length ? { track: jspfTracks(mbids) } : {})
        }
      });
    }
  },
  {
    name: 'listenbrainz_playlist_add_items',
    description:
      'Añade grabaciones a una playlist (requiere el token de ListenBrainz). ' +
      'Por defecto al final; con `offset`, en esa posición.',
    inputSchema: objectSchema(
      { playlist_mbid: PLAYLIST_MBID, recording_mbids: RECORDINGS, offset: OFFSET },
      ['playlist_mbid', 'recording_mbids']
    ),
    run: (lb, args) => {
      const offset = args['offset'] === undefined ? '' : `/${args['offset']}`;
      return lb.post(playlistPath(args, `/item/add${offset}`), {
        playlist: { track: jspfTracks(args['recording_mbids']) }
      });
    }
  },
  {
    name: 'listenbrainz_playlist_remove_items',
    description:
      'Quita items de una playlist por posición (requiere el token de ListenBrainz).',
    inputSchema: objectSchema(
      {
        playlist_mbid: PLAYLIST_MBID,
        index: { type: 'integer', minimum: 0, description: 'Posición del primer item (0-based).' },
        count: { type: 'integer', minimum: 1, description: 'Cuántos quitar (def. 1).' }
      },
      ['playlist_mbid', 'index']
    ),
    run: async (lb, args) =>
      (await lb.post(playlistPath(args, '/item/delete'), {
        index: args['index'],
        count: args['count'] ?? 1
      })) ?? 'Items quitados de la playlist.'
  },
  {
    name: 'listenbrainz_delete_playlist',
    description: 'Borra una playlist entera (requiere el token de ListenBrainz).',
    inputSchema: objectSchema({ playlist_mbid: PLAYLIST_MBID }, ['playlist_mbid']),
    run: async (lb, args) =>
      (await lb.post(playlistPath(args, '/delete'))) ?? 'Playlist borrada.'
  },
  {
    name: 'listenbrainz_set_feedback',
    description:
      'Marca una grabación como favorita (love), rechazada (hate) o quita ' +
      'la marca (clear). Requiere el token de ListenBrainz.',
    inputSchema: objectSchema(
      {
        recording_mbid: { type: 'string', description: 'Recording MBID de MusicBrainz.' },
        feedback: {
          type: 'string',
          enum: ['love', 'hate', 'clear'],
          description: 'love=favorito, hate=rechazo, clear=quitar.'
        }
      },
      ['recording_mbid', 'feedback']
    ),
    run: async (lb, args) =>
      (await lb.post('/feedback/recording-feedback', {
        recording_mbid: args['recording_mbid'],
        score: SCORES[args['feedback']]
      })) ?? 'Feedback guardado.'
  }
];
