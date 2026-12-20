// ==========================================================================
// kodi-reactive-mcp — Tools de favoritos (Favourites.*)
// ==========================================================================
// Listar los favoritos de Kodi, marcar como favorito lo que suena ahora y
// quitarlo.
//
// OJO: `Favourites.AddFavourite` es un INTERRUPTOR. Kodi solo expone
// AddFavourite y GetFavourites, pero llamar a AddFavourite con un item que ya
// es favorito lo QUITA (comprobado contra un Kodi real). Por eso nunca se
// llama a ciegas: antes se mira si el item ya está en la lista y después se
// verifica que el cambio ocurrió. Así "marcar" no puede quitar por error y
// "quitar" no puede añadir por error.
//
// La lógica vive en funciones puras sobre KodiClient (testables con fetch
// falso); `registerFavouritesTools` las cablea al McpServer.
// ==========================================================================

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import type { KodiClient } from '../kodi-client.js';
import { getActivePlayer } from './playback.js';
import { run } from './tool-result.js';

/** Item que Kodi tiene cargado en el reproductor activo. */
interface PlayingItem {
  readonly title?: string;
  readonly label?: string;
  readonly file?: string;
  readonly thumbnail?: string;
}

/** Un favorito tal como lo devuelve Kodi. */
export interface Favourite {
  readonly title: string;
  readonly type: string;
  readonly path?: string;
  readonly thumbnail?: string;
}

/** Lo que suena ahora, listo para guardarse; o el motivo de que no se pueda. */
type Current =
  | { readonly ok: true; readonly title: string; readonly file: string; readonly thumbnail?: string }
  | { readonly ok: false; readonly reason: string };

/** Favoritos guardados, con su total. */
export async function listFavourites(
  kodi: KodiClient
): Promise<{ items: Favourite[]; total: number }> {
  // Con cero favoritos Kodi devuelve `favourites: null`, no una lista vacía.
  const res = await kodi.query<{
    favourites?: Favourite[] | null;
    limits?: { total?: number };
  }>('Favourites.GetFavourites', {
    properties: ['path', 'thumbnail', 'window', 'windowparameter']
  });
  const items = res.favourites ?? [];
  return { items, total: res.limits?.total ?? items.length };
}

/** El favorito de tipo `media` que apunta a esa ruta, si existe. */
async function findByPath(
  kodi: KodiClient,
  path: string
): Promise<Favourite | undefined> {
  const { items } = await listFavourites(kodi);
  return items.find(f => f.type === 'media' && f.path === path);
}

/**
 * Item del reproductor activo. Sin reproductor, o si el item no tiene título
 * o ruta, devuelve el motivo: un favorito `media` sin ruta no se podría
 * reproducir.
 */
async function currentItem(kodi: KodiClient): Promise<Current> {
  const player = await getActivePlayer(kodi);
  if (!player) {
    return { ok: false, reason: 'No hay nada reproduciéndose en Kodi.' };
  }

  const { item } = await kodi.query<{ item?: PlayingItem }>('Player.GetItem', [
    player.playerid,
    ['title', 'file', 'thumbnail']
  ]);

  const title = item?.title || item?.label;
  if (!item?.file || !title) {
    return { ok: false, reason: 'El item actual no tiene título o ruta.' };
  }
  return { ok: true, title, file: item.file, thumbnail: item.thumbnail };
}

/** Lanza el interruptor de Kodi con los datos de un favorito. */
async function toggle(kodi: KodiClient, fav: Favourite): Promise<void> {
  await kodi.command('Favourites.AddFavourite', {
    title: fav.title,
    type: fav.type,
    ...(fav.path ? { path: fav.path } : {}),
    ...(fav.thumbnail ? { thumbnail: fav.thumbnail } : {})
  });
}

/**
 * Marca como favorito lo que suena ahora. Si ya lo era, no toca nada (llamar
 * a AddFavourite lo quitaría). Verifica después que quedó guardado.
 */
export async function favouriteCurrent(kodi: KodiClient): Promise<string> {
  const current = await currentItem(kodi);
  if (!current.ok) {
    return `${current.reason} No hay nada que marcar.`;
  }

  if (await findByPath(kodi, current.file)) {
    return `Ya era favorito: ${current.title}.`;
  }

  await toggle(kodi, {
    title: current.title,
    type: 'media',
    path: current.file,
    thumbnail: current.thumbnail
  });

  if (!(await findByPath(kodi, current.file))) {
    throw new Error(
      `Kodi aceptó la orden pero "${current.title}" no aparece en favoritos.`
    );
  }
  return `Marcado como favorito: ${current.title}.`;
}

/**
 * Quita de favoritos lo que suena ahora. Si no era favorito, no toca nada
 * (llamar a AddFavourite lo añadiría). Reenvía los datos del favorito ya
 * guardado, que son los que Kodi usa para reconocerlo, y verifica después que
 * desapareció.
 */
export async function unfavouriteCurrent(kodi: KodiClient): Promise<string> {
  const current = await currentItem(kodi);
  if (!current.ok) {
    return `${current.reason} No hay nada que quitar.`;
  }

  const stored = await findByPath(kodi, current.file);
  if (!stored) {
    return `No estaba en favoritos: ${current.title}.`;
  }

  await toggle(kodi, stored);

  if (await findByPath(kodi, current.file)) {
    throw new Error(
      `Kodi aceptó la orden pero "${current.title}" sigue en favoritos.`
    );
  }
  return `Quitado de favoritos: ${current.title}.`;
}

/** Registra las tools de favoritos en el servidor MCP. */
export function registerFavouritesTools(
  server: McpServer,
  kodi: KodiClient
): void {
  server.registerTool(
    'kodi_list_favourites',
    {
      description:
        'Lista los favoritos guardados en Kodi (título, tipo, ruta). Con ' +
        'ninguno guardado devuelve una lista vacía.'
    },
    () => run(() => listFavourites(kodi))
  );

  server.registerTool(
    'kodi_favourite_current',
    {
      description:
        'Marca como favorito lo que está sonando ahora en Kodi. Si ya era ' +
        'favorito no hace nada; si no suena nada, lo indica.'
    },
    () => run(() => favouriteCurrent(kodi))
  );

  server.registerTool(
    'kodi_unfavourite_current',
    {
      description:
        'Quita de favoritos lo que está sonando ahora en Kodi. Si no era ' +
        'favorito no hace nada; si no suena nada, lo indica.'
    },
    () => run(() => unfavouriteCurrent(kodi))
  );
}
