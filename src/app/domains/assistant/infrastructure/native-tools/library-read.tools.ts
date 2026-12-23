// ==========================================================================
// INFRASTRUCTURE - Tools nativas de lectura de biblioteca
// ==========================================================================
// Devuelven los identificadores (albumid, songid, movieid...) que consumen las
// tools de cola.
// ==========================================================================

import { Methods } from '@shared/enums/methods';
import { KodiPort, NativeTool, PropertySchema, ToolArgs, objectSchema } from './native-tool';

interface FilterRule {
  field: string;
  operator: string;
  value: string;
}

type IdKey = 'artistid' | 'albumid' | 'genreid';

function rule(field: string, value: string | undefined, operator = 'is'): FilterRule[] {
  return value !== undefined && value !== '' ? [{ field, operator, value }] : [];
}

function combine(rules: FilterRule[]): FilterRule | { and: FilterRule[] } | undefined {
  if (rules.length === 0) {
    return undefined;
  }
  return rules.length === 1 ? rules[0] : { and: rules };
}

/**
 * Filtro por identificador entre los que admite el listado. Con más de uno
 * falla en lugar de elegir en silencio.
 */
function idFilter(args: ToolArgs, allowed: readonly IdKey[]): Record<string, number> | undefined {
  const given = allowed.filter(key => args[key] !== undefined);
  if (given.length > 1) {
    throw new Error(
      `Indica solo uno de: ${allowed.join(', ')} (se recibieron ${given.join(' y ')}).`
    );
  }
  // Kodi no combina un id con filtros de texto: mejor fallar que ignorarlos.
  const text = (['search', 'genre', 'artist', 'album'] as const).filter(key => args[key]);
  if (given.length === 1 && text.length > 0) {
    throw new Error(
      `${given[0]} no se puede combinar con ${text.join(', ')}. Para cruzar filtros quita el id ` +
        'y usa los nombres (genre, artist, album, search).'
    );
  }
  return given.length === 1 ? { [given[0]]: args[given[0]] } : undefined;
}

/** Quita lo que Kodi añade a cada item y no aporta nada al modelo. */
function slimItem(item: unknown): unknown {
  if (item === null || typeof item !== 'object') {
    return item;
  }
  const { type: _type, label, ...rest } = item as Record<string, unknown>;
  const repeated = label === rest['title'] || label === rest['artist'];
  return repeated || label === undefined ? rest : { label, ...rest };
}

async function list(
  kodi: KodiPort,
  method: string,
  key: string,
  params: Record<string, unknown>
): Promise<{ items: unknown[]; total: number }> {
  const result = await kodi.query<Record<string, unknown>>(method, params);
  const items = Array.isArray(result[key]) ? (result[key] as unknown[]).map(slimItem) : [];
  const limits = result['limits'] as { total?: number } | undefined;
  return { items, total: limits?.total ?? items.length };
}

/** Géneros como `"id:nombre"`: con objetos solo cabía un tercio. */
async function genres(
  kodi: KodiPort,
  method: string,
  params: Record<string, unknown>
): Promise<{ items: string[]; total: number }> {
  const { items, total } = await list(kodi, method, 'genres', params);
  const compact = (items as { genreid: number; label?: string }[]).map(
    genre => `${genre.genreid}:${genre.label ?? ''}`
  );
  return { items: compact, total };
}

/** Paginación y orden de Kodi. */
function page(args: ToolArgs, defaultSort: string): Record<string, unknown> {
  const offset: number = args['offset'] ?? 0;
  return {
    limits: { start: offset, end: offset + (args['limit'] ?? 50) },
    sort: { method: args['sort'] ?? defaultSort, order: 'ascending' }
  };
}

function listArgs(
  properties: string[],
  filter: unknown,
  args: ToolArgs,
  defaultSort: string
): Record<string, unknown> {
  return { properties, ...page(args, defaultSort), ...(filter ? { filter } : {}) };
}

const TEXT: PropertySchema = { type: 'string' };
const ID: PropertySchema = { type: 'integer' };
const LIMIT: PropertySchema = { type: 'integer', minimum: 1, maximum: 200 };
const OFFSET: PropertySchema = { type: 'integer', minimum: 0 };

const PAGING = {
  sort: {
    type: 'string',
    description:
      'Método de orden de Kodi (List.Sort), p.ej. "track", "artist", ' +
      '"album", "title", "year", "rating" o "random". Por defecto, un ' +
      'orden sensato según el tipo.'
  },
  limit: LIMIT,
  offset: OFFSET
} as const;

const ARTIST_ID: PropertySchema = {
  type: 'integer',
  description: 'Filtrar por id de artista (rápido; no se combina con filtros de texto).'
};
const ALBUM_ID: PropertySchema = { type: 'integer', description: 'Filtrar por id de álbum.' };
const GENRE_ID: PropertySchema = { type: 'integer', description: 'Filtrar por id de género.' };

const VIDEO_PROPERTIES = { search: TEXT, genre: TEXT, ...PAGING };

/** Películas y series comparten filtros: título y género. */
function videoFilter(args: ToolArgs) {
  return combine([
    ...rule('genre', args['genre']),
    ...rule('title', args['search'], 'contains')
  ]);
}

export const LIBRARY_READ_TOOLS: readonly NativeTool[] = [
  {
    name: 'kodi_list_songs',
    description:
      'Lista canciones de la biblioteca. Filtra por género (p.ej. "Pop"), ' +
      'o por id (artistid/albumid/genreid, más rápido: obtén el id con ' +
      'kodi_list_artists/albums/genres; solo uno a la vez), o por texto ' +
      '(artista/álbum/título); ordena (sort="random" para un mix) y pagina ' +
      'con offset/limit.',
    inputSchema: objectSchema({
      search: TEXT,
      genre: TEXT,
      artist: TEXT,
      album: TEXT,
      artistid: ARTIST_ID,
      albumid: ALBUM_ID,
      genreid: GENRE_ID,
      ...PAGING
    }),
    run: async (kodi, args) => {
      const filter =
        idFilter(args, ['artistid', 'albumid', 'genreid']) ??
        combine([
          ...rule('genre', args['genre']),
          ...rule('artist', args['artist']),
          ...rule('album', args['album']),
          ...rule('title', args['search'], 'contains')
        ]);
      // Solo título (el `songid` llega siempre): así caben las 50 en el resultado.
      return list(
        kodi,
        Methods.AudioLibraryGetSongs,
        'songs',
        listArgs(['title'], filter, args, 'track')
      );
    }
  },
  {
    name: 'kodi_list_albums',
    description:
      'Lista álbumes. Filtra por id (artistid o genreid, solo uno a la vez), ' +
      'o por género, artista o título; pagina.',
    inputSchema: objectSchema({
      search: TEXT,
      genre: TEXT,
      artist: TEXT,
      artistid: ARTIST_ID,
      genreid: GENRE_ID,
      ...PAGING
    }),
    run: async (kodi, args) => {
      const filter =
        idFilter(args, ['artistid', 'genreid']) ??
        combine([
          ...rule('genre', args['genre']),
          ...rule('artist', args['artist']),
          ...rule('album', args['search'], 'contains')
        ]);
      return list(
        kodi,
        Methods.AudioLibraryGetAlbums,
        'albums',
        listArgs(['title', 'year'], filter, args, 'title')
      );
    }
  },
  {
    name: 'kodi_list_artists',
    description:
      'Lista artistas. Filtra por id (genreid o albumid, solo uno a la vez), ' +
      'o por género o nombre; pagina.',
    inputSchema: objectSchema({
      search: TEXT,
      genre: TEXT,
      genreid: GENRE_ID,
      albumid: ALBUM_ID,
      ...PAGING
    }),
    run: async (kodi, args) => {
      const filter =
        idFilter(args, ['genreid', 'albumid']) ??
        combine([
          ...rule('genre', args['genre']),
          ...rule('artist', args['search'], 'contains')
        ]);
      return list(
        kodi,
        Methods.AudioLibraryGetArtists,
        'artists',
        listArgs([], filter, args, 'artist')
      );
    }
  },
  {
    name: 'kodi_list_audio_genres',
    description: 'Lista los géneros musicales de la biblioteca como "id:nombre".',
    inputSchema: objectSchema(),
    run: kodi => genres(kodi, Methods.AudioLibraryGetGenres, {})
  },
  {
    name: 'kodi_list_movies',
    description: 'Lista películas. Filtra por género o título; pagina.',
    inputSchema: objectSchema(VIDEO_PROPERTIES),
    run: (kodi, args) =>
      list(
        kodi,
        Methods.VideoLibraryGetMovies,
        'movies',
        listArgs(['title', 'year', 'genre', 'rating'], videoFilter(args), args, 'title')
      )
  },
  {
    name: 'kodi_list_tvshows',
    description: 'Lista series. Filtra por género o título; pagina.',
    inputSchema: objectSchema(VIDEO_PROPERTIES),
    run: (kodi, args) =>
      list(
        kodi,
        Methods.VideoLibraryGetTVShows,
        'tvshows',
        listArgs(['title', 'year', 'genre'], videoFilter(args), args, 'title')
      )
  },
  {
    name: 'kodi_list_seasons',
    description: 'Lista las temporadas de una serie (por tvshowid).',
    inputSchema: objectSchema({ tvshowid: ID, sort: TEXT, limit: LIMIT, offset: OFFSET }, [
      'tvshowid'
    ]),
    // Como en el MCP, el orden de las temporadas no se puede cambiar.
    run: (kodi, { tvshowid, limit, offset }) =>
      list(kodi, Methods.VideoLibraryGetSeasons, 'seasons', {
        tvshowid,
        properties: ['season', 'showtitle'],
        ...page({ limit, offset }, 'season')
      })
  },
  {
    name: 'kodi_list_episodes',
    description:
      'Lista episodios, opcionalmente de una serie (tvshowid) y/o ' +
      'temporada (season; en Kodi solo tiene sentido junto a tvshowid); ' +
      'búsqueda por título; ordena y pagina.',
    inputSchema: objectSchema({
      tvshowid: ID,
      season: ID,
      search: TEXT,
      sort: TEXT,
      limit: LIMIT,
      offset: OFFSET
    }),
    run: (kodi, args) => {
      const filter = combine(rule('title', args['search'], 'contains'));
      return list(kodi, Methods.VideoLibraryGetEpisodes, 'episodes', {
        ...listArgs(['title', 'season', 'episode', 'showtitle'], filter, args, 'episode'),
        ...(args['tvshowid'] !== undefined ? { tvshowid: args['tvshowid'] } : {}),
        ...(args['season'] !== undefined ? { season: args['season'] } : {})
      });
    }
  },
  {
    name: 'kodi_list_video_genres',
    description: 'Lista los géneros de vídeo de un tipo (movie o tvshow) como "id:nombre".',
    inputSchema: objectSchema({ type: { type: 'string', enum: ['movie', 'tvshow'] } }, ['type']),
    run: (kodi, { type }) => genres(kodi, Methods.VideoLibraryGetGenres, { type })
  }
];
