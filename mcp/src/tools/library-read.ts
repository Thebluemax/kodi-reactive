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
  // inmediato. Un id no se combina con filtros de texto: es un error.
  artistid?: number;
  albumid?: number;
  genreid?: number;
  sort?: string;
  limit?: number;
  offset?: number;
}

/** Nombre de un filtro por identificador. */
type IdKey = 'artistid' | 'albumid' | 'genreid';

/**
 * Filtros por id que Kodi acepta en cada listado (medido contra un Kodi real):
 * en el resto responde `Invalid params`. Cada tool anuncia solo los suyos.
 */
const SONG_IDS: readonly IdKey[] = ['artistid', 'albumid', 'genreid'];
const ALBUM_IDS: readonly IdKey[] = ['artistid', 'genreid'];
const ARTIST_IDS: readonly IdKey[] = ['genreid', 'albumid'];

/**
 * Filtro por identificador (shortcut de Kodi) entre los `allowed` del listado, o
 * `undefined` si no hay ninguno. Con más de uno falla en lugar de elegir en
 * silencio: el agente debe saber que solo se aplica uno.
 */
function idFilter(
  p: ListParams,
  allowed: readonly IdKey[]
): Record<string, number> | undefined {
  const given = allowed.filter(key => p[key] !== undefined);
  if (given.length > 1) {
    throw new Error(`Indica solo uno de: ${allowed.join(', ')} (se recibieron ${given.join(' y ')}).`);
  }
  // Kodi no combina un id con filtros de texto: mejor fallar que ignorarlos.
  const text = (['search', 'genre', 'artist', 'album'] as const).filter(key => p[key]);
  if (given.length === 1 && text.length > 0) {
    throw new Error(
      `${given[0]} no se puede combinar con ${text.join(', ')}. Para cruzar filtros quita el id ` +
        'y usa los nombres (genre, artist, album, search).'
    );
  }
  return given.length === 1 ? { [given[0]]: p[given[0]] as number } : undefined;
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

// Solo el título (el `songid` llega siempre): con la ruta del fichero solo
// cabían 16 de 50 canciones en el contexto del agente. Las propiedades de JOIN
// (artist/album/genre) además son MUY lentas en bibliotecas grandes.
const SONG_PROPS = ['title'];
const ALBUM_PROPS = ['title', 'year'];
const ARTIST_PROPS: string[] = [];

/**
 * Canciones; filtrables por id (artistid/albumid/genreid, rápido) o por texto
 * (género/artista/álbum/título). El id va solo, sin texto.
 */
export async function listSongs(
  kodi: KodiClient,
  p: ListParams
): Promise<ListResult> {
  const filter =
    idFilter(p, SONG_IDS) ??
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

/** Álbumes; filtrables por id (artistid o genreid) o texto (género/artista/título). */
export async function listAlbums(
  kodi: KodiClient,
  p: ListParams
): Promise<ListResult> {
  const filter =
    idFilter(p, ALBUM_IDS) ??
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

/** Artistas; filtrables por id (genreid o albumid), género y nombre. */
export async function listArtists(
  kodi: KodiClient,
  p: ListParams
): Promise<ListResult> {
  const filter =
    idFilter(p, ARTIST_IDS) ??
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

/** Géneros como `"id:nombre"`: con objetos solo cabía un tercio. */
async function genreQuery(
  kodi: KodiClient,
  method: string,
  params: Record<string, unknown>
): Promise<ListResult> {
  const { items, total } = await listQuery(kodi, method, 'genres', params);
  const compact = (items as { genreid: number; label?: string }[]).map(
    genre => `${genre.genreid}:${genre.label ?? ''}`
  );
  return { items: compact, total };
}

/** Géneros de audio. */
export async function listAudioGenres(kodi: KodiClient): Promise<ListResult> {
  return genreQuery(kodi, Methods.AudioLibraryGetGenres, {});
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
  return genreQuery(kodi, Methods.VideoLibraryGetGenres, { type });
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

/** Paginación y orden, comunes a todas las tools de lista. */
const PAGING_SHAPE = {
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

const ARTIST_ID = z
  .number()
  .int()
  .optional()
  .describe('Filtrar por id de artista (rápido; no se combina con filtros de texto).');
const ALBUM_ID = z.number().int().optional().describe('Filtrar por id de álbum.');
const GENRE_ID = z.number().int().optional().describe('Filtrar por id de género.');

// Cada tool anuncia solo los filtros que su método de Kodi acepta (ver `*_IDS`).
// Los ids son mutuamente excluyentes: con dos a la vez la tool devuelve un error.
const SONGS_SHAPE = {
  search: z.string().optional(),
  genre: z.string().optional(),
  artist: z.string().optional(),
  album: z.string().optional(),
  artistid: ARTIST_ID,
  albumid: ALBUM_ID,
  genreid: GENRE_ID,
  ...PAGING_SHAPE
};

const ALBUMS_SHAPE = {
  search: z.string().optional(),
  genre: z.string().optional(),
  artist: z.string().optional(),
  artistid: ARTIST_ID,
  genreid: GENRE_ID,
  ...PAGING_SHAPE
};

const ARTISTS_SHAPE = {
  search: z.string().optional(),
  genre: z.string().optional(),
  genreid: GENRE_ID,
  albumid: ALBUM_ID,
  ...PAGING_SHAPE
};

/** Películas y series: solo texto y género. */
const VIDEO_SHAPE = {
  search: z.string().optional(),
  genre: z.string().optional(),
  ...PAGING_SHAPE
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
        'kodi_list_artists/albums/genres; solo uno a la vez), o por texto ' +
        '(artista/álbum/título); ordena (sort="random" para un mix) y pagina ' +
        'con offset/limit.',
      inputSchema: SONGS_SHAPE
    },
    args => run(() => listSongs(kodi, args))
  );

  server.registerTool(
    'kodi_list_albums',
    {
      description:
        'Lista álbumes. Filtra por id (artistid o genreid, solo uno a la vez), ' +
        'o por género, artista o título; pagina.',
      inputSchema: ALBUMS_SHAPE
    },
    args => run(() => listAlbums(kodi, args))
  );

  server.registerTool(
    'kodi_list_artists',
    {
      description:
        'Lista artistas. Filtra por id (genreid o albumid, solo uno a la vez), ' +
        'o por género o nombre; pagina.',
      inputSchema: ARTISTS_SHAPE
    },
    args => run(() => listArtists(kodi, args))
  );

  server.registerTool(
    'kodi_list_audio_genres',
    { description: 'Lista los géneros musicales de la biblioteca como "id:nombre".' },
    () => run(() => listAudioGenres(kodi))
  );

  server.registerTool(
    'kodi_list_movies',
    {
      description: 'Lista películas. Filtra por género o título; pagina.',
      inputSchema: VIDEO_SHAPE
    },
    args => run(() => listMovies(kodi, args))
  );

  server.registerTool(
    'kodi_list_tvshows',
    {
      description: 'Lista series. Filtra por género o título; pagina.',
      inputSchema: VIDEO_SHAPE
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
      description: 'Lista los géneros de vídeo de un tipo (movie o tvshow) como "id:nombre".',
      inputSchema: { type: z.enum(['movie', 'tvshow']) }
    },
    ({ type }) => run(() => listVideoGenres(kodi, type))
  );
}
