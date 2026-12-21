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
  // Filtros por identificador (rápidos e indexados en Kodi). Filtrar canciones
  // por NOMBRE de artista/álbum es muy lento en bibliotecas grandes; por id es
  // inmediato. Si se da un id, tiene prioridad sobre los filtros por texto.
  artistid?: number;
  albumid?: number;
  genreid?: number;
  sort?: string;
  limit?: number;
  offset?: number;
}

/** Filtro por identificador (shortcut de Kodi), o `undefined` si no hay ninguno. */
function idFilter(p: ListParams): Record<string, number> | undefined {
  if (p.artistid !== undefined) return { artistid: p.artistid };
  if (p.albumid !== undefined) return { albumid: p.albumid };
  if (p.genreid !== undefined) return { genreid: p.genreid };
  return undefined;
}

interface ListResult {
  items: unknown[];
  total: number;
}

/**
 * Quita lo que Kodi añade a cada item y no aporta nada al agente, para ahorrar
 * tokens: `type` (la tool ya dice qué lista) y `label` cuando solo repite el
 * título o el nombre del item. En los géneros `label` ES el nombre y se conserva.
 */
export function slimItem(item: unknown): unknown {
  if (item === null || typeof item !== 'object') {
    return item;
  }
  const { type: _type, label, ...rest } = item as Record<string, unknown>;
  const repeated = label === rest['title'] || label === rest['artist'];
  return repeated || label === undefined ? rest : { label, ...rest };
}

/** Ejecuta una consulta de lista y normaliza items + total. */
async function listQuery(
  kodi: KodiClient,
  method: string,
  resultKey: string,
  params: Record<string, unknown>
): Promise<ListResult> {
  const res = await kodi.query<Record<string, unknown>>(method, params);
  const items = Array.isArray(res[resultKey]) ? (res[resultKey] as unknown[]).map(slimItem) : [];
  const resLimits = res['limits'] as { total?: number } | undefined;
  return { items, total: resLimits?.total ?? items.length };
}

/** Construye los params por nombre, con orden por defecto y filtro opcional. */
function listArgs(
  properties: string[],
  filter: unknown,
  p: ListParams,
  defaultSort: string
): Record<string, unknown> {
  return {
    properties,
    limits: limits(p.offset, p.limit),
    sort: sortOf(p.sort, defaultSort),
    ...(filter ? { filter } : {})
  };
}

// -- Audio ----------------------------------------------------------------

// Las propiedades de JOIN sobre canciones (artist/album/genre) son MUY lentas
// en bibliotecas grandes o con almacenamiento lento (cada fila cruza tablas).
// El default se queda ligero; el id del artista/álbum ya identifica el origen,
// y la ruta del fichero muestra carpeta de artista/álbum.
const SONG_PROPS = ['title', 'track', 'duration', 'file'];
const ALBUM_PROPS = ['title', 'year'];
const ARTIST_PROPS: string[] = [];

/**
 * Canciones; filtrables por id (artistid/albumid/genreid, rápido) o por texto
 * (género/artista/álbum/título). El id tiene prioridad.
 */
export async function listSongs(
  kodi: KodiClient,
  p: ListParams
): Promise<ListResult> {
  const filter =
    idFilter(p) ??
    combineFilter([
      ...rule('genre', p.genre),
      ...rule('artist', p.artist),
      ...rule('album', p.album),
      ...rule('title', p.search, 'contains')
    ]);
  return listQuery(
    kodi,
    Methods.AudioLibraryGetSongs,
    'songs',
    listArgs(SONG_PROPS, filter, p, 'track')
  );
}

/** Álbumes; filtrables por id (artistid/genreid) o texto (género/artista/título). */
export async function listAlbums(
  kodi: KodiClient,
  p: ListParams
): Promise<ListResult> {
  const filter =
    idFilter(p) ??
    combineFilter([
      ...rule('genre', p.genre),
      ...rule('artist', p.artist),
      ...rule('album', p.search, 'contains')
    ]);
  return listQuery(
    kodi,
    Methods.AudioLibraryGetAlbums,
    'albums',
    listArgs(ALBUM_PROPS, filter, p, 'title')
  );
}

/** Artistas; filtrables por género (genreid o nombre) y nombre. */
export async function listArtists(
  kodi: KodiClient,
  p: ListParams
): Promise<ListResult> {
  const filter =
    idFilter(p) ??
    combineFilter([
      ...rule('genre', p.genre),
      ...rule('artist', p.search, 'contains')
    ]);
  return listQuery(
    kodi,
    Methods.AudioLibraryGetArtists,
    'artists',
    listArgs(ARTIST_PROPS, filter, p, 'artist')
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
  const filter = combineFilter([
    ...rule('genre', p.genre),
    ...rule('title', p.search, 'contains')
  ]);
  return listQuery(
    kodi,
    Methods.VideoLibraryGetMovies,
    'movies',
    listArgs(MOVIE_PROPS, filter, p, 'title')
  );
}

/** Series; filtrables por género y título. */
export async function listTVShows(
  kodi: KodiClient,
  p: ListParams
): Promise<ListResult> {
  const filter = combineFilter([
    ...rule('genre', p.genre),
    ...rule('title', p.search, 'contains')
  ]);
  return listQuery(
    kodi,
    Methods.VideoLibraryGetTVShows,
    'tvshows',
    listArgs(TVSHOW_PROPS, filter, p, 'title')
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
    return { content: [{ type: 'text', text: JSON.stringify(data) }] };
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
  artistid: z
    .number()
    .int()
    .optional()
    .describe('Filtrar por id de artista (rápido; prioritario sobre el nombre).'),
  albumid: z.number().int().optional().describe('Filtrar por id de álbum.'),
  genreid: z.number().int().optional().describe('Filtrar por id de género.'),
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
        'o por id (artistid/albumid/genreid, más rápido: obtén el id con ' +
        'kodi_list_artists/albums/genres), o por texto (artista/álbum/título); ' +
        'ordena (sort="random" para un mix) y pagina con offset/limit.',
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
