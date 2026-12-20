import { test } from 'node:test';
import assert from 'node:assert/strict';

import { KodiClient, type FetchFn } from '../kodi-client.js';
import { favouriteCurrent, listFavourites } from './favourites.js';

interface SentCall {
  method: string;
  params: unknown;
}

/** KodiClient con fetch falso que responde por método y registra lo enviado. */
function stubKodi(
  results: Record<string, unknown>,
  sent: SentCall[] = []
): { kodi: KodiClient; sent: SentCall[] } {
  const fetchFn: FetchFn = (async (_url: unknown, init?: RequestInit) => {
    const body = JSON.parse(init!.body as string) as {
      method: string;
      params?: unknown;
    };
    sent.push({ method: body.method, params: body.params });
    return {
      ok: true,
      status: 200,
      json: async () => ({ result: results[body.method] })
    } as Response;
  }) as FetchFn;

  return {
    kodi: new KodiClient({ url: 'http://kodi/jsonrpc' }, { fetchFn }),
    sent
  };
}

const PLAYER = [{ playerid: 0, type: 'audio' }];

test('favouriteCurrent: lee el item y lo guarda como favorito de tipo media', async () => {
  const { kodi, sent } = stubKodi({
    'Player.GetActivePlayers': PLAYER,
    'Player.GetItem': {
      item: {
        title: 'Angel Eléctrico',
        file: '/media/Soda Stereo/08 Angel Eléctrico.flac',
        thumbnail: 'image://cover.jpg/'
      }
    },
    'Favourites.AddFavourite': 'OK'
  });

  const msg = await favouriteCurrent(kodi);

  assert.deepEqual(
    sent.map(c => c.method),
    ['Player.GetActivePlayers', 'Player.GetItem', 'Favourites.AddFavourite']
  );
  assert.deepEqual(sent[1].params, [0, ['title', 'file', 'thumbnail']]);
  assert.deepEqual(sent[2].params, {
    title: 'Angel Eléctrico',
    type: 'media',
    path: '/media/Soda Stereo/08 Angel Eléctrico.flac',
    thumbnail: 'image://cover.jpg/'
  });
  assert.match(msg, /Angel Eléctrico/);
});

test('favouriteCurrent: sin carátula no manda la clave thumbnail', async () => {
  const { kodi, sent } = stubKodi({
    'Player.GetActivePlayers': PLAYER,
    'Player.GetItem': { item: { title: 'Tema', file: '/m/tema.flac' } },
    'Favourites.AddFavourite': 'OK'
  });

  await favouriteCurrent(kodi);

  const add = sent.find(c => c.method === 'Favourites.AddFavourite');
  assert.equal('thumbnail' in (add!.params as object), false);
});

test('favouriteCurrent: usa label si el item no trae title', async () => {
  const { kodi, sent } = stubKodi({
    'Player.GetActivePlayers': PLAYER,
    'Player.GetItem': { item: { label: 'Etiqueta', file: '/m/x.flac' } },
    'Favourites.AddFavourite': 'OK'
  });

  await favouriteCurrent(kodi);

  const add = sent.find(c => c.method === 'Favourites.AddFavourite');
  assert.equal((add!.params as { title: string }).title, 'Etiqueta');
});

test('favouriteCurrent: sin reproductor activo no escribe nada', async () => {
  const { kodi, sent } = stubKodi({ 'Player.GetActivePlayers': [] });

  const msg = await favouriteCurrent(kodi);

  assert.match(msg, /nada reproduciéndose/i);
  assert.equal(
    sent.find(c => c.method === 'Favourites.AddFavourite'),
    undefined
  );
});

test('favouriteCurrent: item sin ruta no se guarda (no sería reproducible)', async () => {
  const { kodi, sent } = stubKodi({
    'Player.GetActivePlayers': PLAYER,
    'Player.GetItem': { item: { title: 'Sin ruta' } }
  });

  const msg = await favouriteCurrent(kodi);

  assert.match(msg, /no se puede guardar/i);
  assert.equal(
    sent.find(c => c.method === 'Favourites.AddFavourite'),
    undefined
  );
});

test('listFavourites: devuelve items y total', async () => {
  const { kodi } = stubKodi({
    'Favourites.GetFavourites': {
      favourites: [{ title: 'Tema', type: 'media', path: '/m/tema.flac' }],
      limits: { total: 1 }
    }
  });

  const res = await listFavourites(kodi);

  assert.equal(res.total, 1);
  assert.equal(res.items[0].title, 'Tema');
});

test('listFavourites: con cero favoritos Kodi devuelve null y sale lista vacía', async () => {
  const { kodi } = stubKodi({
    'Favourites.GetFavourites': {
      favourites: null,
      limits: { end: 0, start: 0, total: 0 }
    }
  });

  const res = await listFavourites(kodi);

  assert.deepEqual(res, { items: [], total: 0 });
});
