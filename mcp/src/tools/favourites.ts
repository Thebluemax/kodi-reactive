// ==========================================================================
// kodi-reactive-mcp — Tools de favoritos (Favourites.*)
// ==========================================================================
// Listar los favoritos de Kodi y marcar como favorito lo que suena ahora.
// Kodi no expone un RemoveFavourite por JSON-RPC, así que no hay tool de
// borrado. La lógica vive en funciones puras sobre KodiClient (testables con
// fetch falso); `registerFavouritesTools` las cablea al McpServer.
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

/**
 * Marca como favorito lo que suena ahora. Sin reproductor activo, o si el item
 * no tiene ruta, avisa sin escribir nada: un favorito de tipo `media` sin ruta
 * no se podría reproducir.
 */
export async function favouriteCurrent(kodi: KodiClient): Promise<string> {
  const player = await getActivePlayer(kodi);
  if (!player) {
    return 'No hay nada reproduciéndose en Kodi: no hay nada que marcar.';
  }

  const { item } = await kodi.query<{ item?: PlayingItem }>('Player.GetItem', [
    player.playerid,
    ['title', 'file', 'thumbnail']
  ]);

  const title = item?.title || item?.label;
  if (!item?.file || !title) {
    return 'El item actual no tiene título o ruta: no se puede guardar como favorito.';
  }

  await kodi.command('Favourites.AddFavourite', {
    title,
    type: 'media',
    path: item.file,
    ...(item.thumbnail ? { thumbnail: item.thumbnail } : {})
  });
  return `Marcado como favorito: ${title}.`;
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
        'Marca como favorito lo que está sonando ahora en Kodi. Si no suena ' +
        'nada, no hace nada y lo indica.'
    },
    () => run(() => favouriteCurrent(kodi))
  );
}
