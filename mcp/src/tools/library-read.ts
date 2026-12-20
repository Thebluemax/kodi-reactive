// ==========================================================================
// kodi-reactive-mcp — Tools de lectura de biblioteca
// ==========================================================================
// Solo lectura: explorar la biblioteca de audio y vídeo de Kodi. Devuelven los
// identificadores (albumid, songid, movieid...) que consumen las tools de cola
// (grupo 6). Lógica en funciones puras sobre KodiClient; el registro al final.
// ==========================================================================

import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import { Methods } from '../../../src/app/shared/enums/methods.js';
import type { KodiClient } from '../kodi-client.js';

// -- Filtro y paginación --------------------------------------------------

/** Regla de filtro de Kodi (List.Filter). */
interface FilterRule {
  field: string;
  operator: string;
  value: string;
}

/** Devuelve `[regla]` si hay valor, o `[]` para encadenar con el spread. */
function rule(
  field: string,
  value: string | undefined,
  operator = 'is'
): FilterRule[] {
  return value !== undefined && value !== '' ? [{ field, operator, value }] : [];
}

/** Combina reglas en un filtro de Kodi, o `undefined` si no hay ninguna. */
function combineFilter(
  rules: FilterRule[]
): FilterRule | { and: FilterRule[] } | undefined {
  if (rules.length === 0) {
    return undefined;
  }
  return rules.length === 1 ? rules[0] : { and: rules };
}

/** Límites de Kodi `{start, end}` (end exclusivo) a partir de offset/limit. */
function limits(offset = 0, limit = 50): { start: number; end: number } {
  return { start: offset, end: offset + limit };
}

/** Orden de Kodi (List.Sort): el método pedido o el por defecto del tipo. */
function sortOf(
  method: string | undefined,
  fallback: string
): { method: string; order: string } {
  return { method: method ?? fallback, order: 'ascending' };
}

/** Parámetros comunes de filtrado/paginación/orden de las tools de lista. */
interface ListParams {
  search?: string;
  genre?: string;
  artist?: string;
  album?: string;
  sort?: string;
  limit?: number;
  offset?: number;
}

interface ListResult {
  items: unknown[];
  total: number;
}

/** Ejecuta una consulta de lista y normaliza items + total. */
async function listQuery(
  kodi: KodiClient,
  method: string,
  resultKey: string,
  params: Record<string, unknown>
): Promise<ListResult> {
  const res = await kodi.query<Record<string, unknown>>(method, params);
  const items = Array.isArray(res[resultKey]) ? (res[resultKey] as unknown[]) : [];
  const resLimits = res['limits'] as { total?: number } | undefined;
  return { items, total: resLimits?.total ?? items.length };
}

/** Construye los params por nombre, con orden por defecto y filtro opcional. */
function listArgs(
  properties: string[],
  rules: FilterRule[],
  p: ListParams,
  defaultSort: string
): Record<string, unknown> {
  const filter = combineFilter(rules);
  return {
    properties,
    limits: limits(p.offset, p.limit),
    sort: sortOf(p.sort, defaultSort),
    ...(filter ? { filter } : {})
  };
}

// -- Audio ----------------------------------------------------------------

const SONG_PROPS = ['title', 'artist', 'album', 'genre', 'duration', 'track', 'file'];
const ALBUM_PROPS = ['title', 'artist', 'genre', 'year'];
const ARTIST_PROPS = ['genre'];

/** Canciones; filtrables por género, artista, álbum y título. */
export async function listSongs(
  kodi: KodiClient,
  p: ListParams
): Promise<ListResult> {
  const rules = [
    ...rule('genre', p.genre),
    ...rule('artist', p.artist),
    ...rule('album', p.album),
    ...rule('title', p.search, 'contains')
  ];
  return listQuery(
    kodi,
    Methods.AudioLibraryGetSongs,
    'songs',
    listArgs(SONG_PROPS, rules, p, 'track')
  );
}

/** Álbumes; filtrables por género, artista y título. */
export async function listAlbums(
  kodi: KodiClient,
  p: ListParams
): Promise<ListResult> {
  const rules = [
    ...rule('genre', p.genre),
    ...rule('artist', p.artist),
    ...rule('album', p.search, 'contains')
  ];
  return listQuery(
    kodi,
    Methods.AudioLibraryGetAlbums,
    'albums',
    listArgs(ALBUM_PROPS, rules, p, 'title')
  );
}

/** Artistas; filtrables por género y nombre. */
export async function listArtists(
  kodi: KodiClient,
  p: ListParams
): Promise<ListResult> {
  const rules = [
    ...rule('genre', p.genre),
    ...rule('artist', p.search, 'contains')
  ];
  return listQuery(
    kodi,
    Methods.AudioLibraryGetArtists,
    'artists',
    listArgs(ARTIST_PROPS, rules, p, 'artist')
  );
}

/** Géneros de audio. */
export async function listAudioGenres(kodi: KodiClient): Promise<ListResult> {
  return listQuery(kodi, Methods.AudioLibraryGetGenres, 'genres', {});
}

// -- Vídeo ----------------------------------------------------------------

const MOVIE_PROPS = ['title', 'year', 'genre', 'rating'];
const TVSHOW_PROPS = ['title', 'year', 'genre'];
const SEASON_PROPS = ['season', 'showtitle'];
const EPISODE_PROPS = ['title', 'season', 'episode', 'showtitle'];

/** Películas; filtrables por género y título. */
export async function listMovies(
  kodi: KodiClient,
  p: ListParams
): Promise<ListResult> {
  const rules = [
    ...rule('genre', p.genre),
    ...rule('title', p.search, 'contains')
  ];
  return listQuery(
    kodi,
    Methods.VideoLibraryGetMovies,
    'movies',
    listArgs(MOVIE_PROPS, rules, p, 'title')
  );
}

/** Series; filtrables por género y título. */
export async function listTVShows(
  kodi: KodiClient,
  p: ListParams
): Promise<ListResult> {
  const rules = [
    ...rule('genre', p.genre),
    ...rule('title', p.search, 'contains')
  ];
  return listQuery(
    kodi,
    Methods.VideoLibraryGetTVShows,
    'tvshows',
    listArgs(TVSHOW_PROPS, rules, p, 'title')
  );
}

/** Temporadas de una serie. */
export async function listSeasons(
  kodi: KodiClient,
  tvshowid: number,
  p: ListParams
): Promise<ListResult> {
  return listQuery(kodi, Methods.VideoLibraryGetSeasons, 'seasons', {
    tvshowid,
    properties: SEASON_PROPS,
    limits: limits(p.offset, p.limit),
    sort: sortOf(p.sort, 'season')
  });
}

/** Episodios; opcionalmente de una serie y/o temporada concretas. */
export async function listEpisodes(
  kodi: KodiClient,
  p: ListParams & { tvshowid?: number; season?: number }
): Promise<ListResult> {
  const args: Record<string, unknown> = {
    properties: EPISODE_PROPS,
    limits: limits(p.offset, p.limit),
    sort: sortOf(p.sort, 'episode')
  };
  if (p.tvshowid !== undefined) {
    args['tvshowid'] = p.tvshowid;
  }
  if (p.season !== undefined) {
    args['season'] = p.season;
  }
  const rules = [...rule('title', p.search, 'contains')];
  const filter = combineFilter(rules);
  if (filter) {
    args['filter'] = filter;
  }
  return listQuery(kodi, Methods.VideoLibraryGetEpisodes, 'episodes', args);
}

/** Géneros de vídeo de un tipo (`movie` o `tvshow`). */
export async function listVideoGenres(
  kodi: KodiClient,
  type: 'movie' | 'tvshow'
): Promise<ListResult> {
  return listQuery(kodi, Methods.VideoLibraryGetGenres, 'genres', { type });
}

// -- Registro -------------------------------------------------------------

/** Envuelve una acción de tool: traduce un fallo a resultado de error MCP. */
async function run(
  work: () => Promise<unknown>
): Promise<{ content: { type: 'text'; text: string }[]; isError?: boolean }> {
  try {
    const data = await work();
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { content: [{ type: 'text', text: message }], isError: true };
  }
}

/** Shape zod común de filtrado/paginación. */
const LIST_SHAPE = {
  search: z.string().optional(),
  genre: z.string().optional(),
  artist: z.string().optional(),
  album: z.string().optional(),
  sort: z
    .string()
    .optional()
    .describe(
      'Método de orden de Kodi (List.Sort), p.ej. "track", "artist", ' +
        '"album", "title", "year", "rating" o "random". Por defecto, un ' +
        'orden sensato según el tipo.'
    ),
  limit: z.number().int().min(1).max(200).optional(),
  offset: z.number().int().min(0).optional()
};

/** Registra las tools de lectura de biblioteca en el servidor MCP. */
export function registerLibraryReadTools(
  server: McpServer,
  kodi: KodiClient
): void {
  server.registerTool(
    'kodi_list_songs',
    {
      description:
        'Lista canciones de la biblioteca. Filtra por género (p.ej. "Pop"), ' +
        'artista, álbum o búsqueda por título; ordena (sort="random" para un ' +
        'mix) y pagina con offset/limit.',
      inputSchema: LIST_SHAPE
    },
    args => run(() => listSongs(kodi, args))
  );

  server.registerTool(
    'kodi_list_albums',
    {
      description:
        'Lista álbumes. Filtra por género, artista o título; pagina.',
      inputSchema: LIST_SHAPE
    },
    args => run(() => listAlbums(kodi, args))
  );

  server.registerTool(
    'kodi_list_artists',
    {
      description: 'Lista artistas. Filtra por género o nombre; pagina.',
      inputSchema: LIST_SHAPE
    },
    args => run(() => listArtists(kodi, args))
  );

  server.registerTool(
    'kodi_list_audio_genres',
    { description: 'Lista los géneros musicales de la biblioteca.' },
    () => run(() => listAudioGenres(kodi))
  );

  server.registerTool(
    'kodi_list_movies',
    {
      description: 'Lista películas. Filtra por género o título; pagina.',
      inputSchema: LIST_SHAPE
    },
    args => run(() => listMovies(kodi, args))
  );

  server.registerTool(
    'kodi_list_tvshows',
    {
      description: 'Lista series. Filtra por género o título; pagina.',
      inputSchema: LIST_SHAPE
    },
    args => run(() => listTVShows(kodi, args))
  );

  server.registerTool(
    'kodi_list_seasons',
    {
      description: 'Lista las temporadas de una serie (por tvshowid).',
      inputSchema: {
        tvshowid: z.number().int(),
        sort: z.string().optional(),
        limit: z.number().int().min(1).max(200).optional(),
        offset: z.number().int().min(0).optional()
      }
    },
    ({ tvshowid, limit, offset }) =>
      run(() => listSeasons(kodi, tvshowid, { limit, offset }))
  );

  server.registerTool(
    'kodi_list_episodes',
    {
      description:
        'Lista episodios, opcionalmente de una serie (tvshowid) y/o ' +
        'temporada (season; en Kodi solo tiene sentido junto a tvshowid); ' +
        'búsqueda por título; ordena y pagina.',
      inputSchema: {
        tvshowid: z.number().int().optional(),
        season: z.number().int().optional(),
        search: z.string().optional(),
        sort: z.string().optional(),
        limit: z.number().int().min(1).max(200).optional(),
        offset: z.number().int().min(0).optional()
      }
    },
    args => run(() => listEpisodes(kodi, args))
  );

  server.registerTool(
    'kodi_list_video_genres',
    {
      description: 'Lista los géneros de vídeo de un tipo (movie o tvshow).',
      inputSchema: { type: z.enum(['movie', 'tvshow']) }
    },
    ({ type }) => run(() => listVideoGenres(kodi, type))
  );
}
