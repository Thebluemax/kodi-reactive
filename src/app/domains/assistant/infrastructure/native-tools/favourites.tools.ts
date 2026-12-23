// ==========================================================================
// INFRASTRUCTURE - Tools nativas de favoritos de Kodi
// ==========================================================================
// `Favourites.AddFavourite` es un INTERRUPTOR: con algo que ya es favorito, lo
// quita. Por eso antes se mira la lista y después se comprueba el cambio, como
// en el servidor MCP.
// ==========================================================================

import { KodiPort, NativeTool, objectSchema } from './native-tool';

interface Favourite {
  readonly title: string;
  readonly type: string;
  readonly path?: string;
  readonly thumbnail?: string;
}

async function listFavourites(kodi: KodiPort): Promise<{ items: Favourite[]; total: number }> {
  // Sin favoritos, Kodi devuelve `favourites: null`.
  const result = await kodi.query<{
    favourites?: Favourite[] | null;
    limits?: { total?: number };
  }>('Favourites.GetFavourites', {
    properties: ['path', 'thumbnail', 'window', 'windowparameter']
  });
  const items = result.favourites ?? [];
  return { items, total: result.limits?.total ?? items.length };
}

async function findByPath(kodi: KodiPort, path: string): Promise<Favourite | undefined> {
  const { items } = await listFavourites(kodi);
  return items.find(item => item.type === 'media' && item.path === path);
}

/** Lo que suena, o el motivo por el que no se puede guardar. */
async function currentItem(kodi: KodiPort): Promise<Favourite | string> {
  const players = await kodi.query<{ playerid: number }[]>('Player.GetActivePlayers');
  if (players.length === 0) {
    return 'No hay nada reproduciéndose en Kodi.';
  }

  const { item } = await kodi.query<{
    item?: { title?: string; label?: string; file?: string; thumbnail?: string };
  }>('Player.GetItem', [players[0].playerid, ['title', 'file', 'thumbnail']]);
  const title = item?.title || item?.label;
  if (!item?.file || !title) {
    return 'El item actual no tiene título o ruta.';
  }
  return { title, type: 'media', path: item.file, thumbnail: item.thumbnail };
}

function toggle(kodi: KodiPort, { title, type, path, thumbnail }: Favourite): Promise<void> {
  return kodi.command('Favourites.AddFavourite', {
    title,
    type,
    ...(path ? { path } : {}),
    ...(thumbnail ? { thumbnail } : {})
  });
}

async function favouriteCurrent(kodi: KodiPort): Promise<string> {
  const current = await currentItem(kodi);
  if (typeof current === 'string') {
    return `${current} No hay nada que marcar.`;
  }
  if (await findByPath(kodi, current.path!)) {
    return `Ya era favorito: ${current.title}.`;
  }

  await toggle(kodi, current);

  if (!(await findByPath(kodi, current.path!))) {
    throw new Error(`Kodi aceptó la orden pero "${current.title}" no aparece en favoritos.`);
  }
  return `Marcado como favorito: ${current.title}.`;
}

async function unfavouriteCurrent(kodi: KodiPort): Promise<string> {
  const current = await currentItem(kodi);
  if (typeof current === 'string') {
    return `${current} No hay nada que quitar.`;
  }
  const stored = await findByPath(kodi, current.path!);
  if (!stored) {
    return `No estaba en favoritos: ${current.title}.`;
  }

  // Con los datos ya guardados, que son los que Kodi usa para reconocerlo.
  await toggle(kodi, stored);

  if (await findByPath(kodi, current.path!)) {
    throw new Error(`Kodi aceptó la orden pero "${current.title}" sigue en favoritos.`);
  }
  return `Quitado de favoritos: ${current.title}.`;
}

export const FAVOURITES_TOOLS: readonly NativeTool[] = [
  {
    name: 'kodi_list_favourites',
    description:
      'Lista los favoritos guardados en Kodi (título, tipo, ruta). Con ' +
      'ninguno guardado devuelve una lista vacía.',
    inputSchema: objectSchema(),
    run: listFavourites
  },
  {
    name: 'kodi_favourite_current',
    description:
      'Marca como favorito lo que está sonando ahora en Kodi. Si ya era ' +
      'favorito no hace nada; si no suena nada, lo indica.',
    inputSchema: objectSchema(),
    run: favouriteCurrent
  },
  {
    name: 'kodi_unfavourite_current',
    description:
      'Quita de favoritos lo que está sonando ahora en Kodi. Si no era ' +
      'favorito no hace nada; si no suena nada, lo indica.',
    inputSchema: objectSchema(),
    run: unfavouriteCurrent
  }
];
