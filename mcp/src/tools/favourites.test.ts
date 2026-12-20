import { test } from 'node:test';
import assert from 'node:assert/strict';

import { KodiClient, type FetchFn } from '../kodi-client.js';
import {
  favouriteCurrent,
  listFavourites,
  unfavouriteCurrent,
  type Favourite
} from './favourites.js';

interface SentCall {
  method: string;
  params: unknown;
}

interface FakeKodiOptions {
  /** Lo que suena; `null` = nada reproduciéndose. */
  readonly playing: { title?: string; label?: string; file?: string; thumbnail?: string } | null;
  /** Favoritos que ya tiene Kodi. */
  readonly favourites?: Favourite[];
  /** `false` imita un Kodi que acepta la orden pero no cambia nada. */
  readonly toggles?: boolean;
}

/**
 * Kodi falso con ESTADO. `Favourites.AddFavourite` se comporta como el real
 * (comprobado en vivo): es un interruptor por ruta; si el item ya es favorito,
 * lo quita.
 */
function fakeKodi(options: FakeKodiOptions): {
  kodi: KodiClient;
  sent: SentCall[];
  favourites: Favourite[];
} {
  const sent: SentCall[] = [];
  const favourites: Favourite[] = [...(options.favourites ?? [])];
  const toggles = options.toggles ?? true;

  const fetchFn: FetchFn = (async (_url: unknown, init?: RequestInit) => {
    const body = JSON.parse(init!.body as string) as {
      method: string;
      params?: unknown;
    };
    sent.push({ method: body.method, params: body.params });

    let result: unknown;
    switch (body.method) {
      case 'Player.GetActivePlayers':
        result = options.playing ? [{ playerid: 0, type: 'audio' }] : [];
        break;
      case 'Player.GetItem':
        result = { item: options.playing };
        break;
      case 'Favourites.GetFavourites':
        // Con cero favoritos el Kodi real devuelve `favourites: null`.
        result = {
          favourites: favourites.length ? favourites : null,
          limits: { start: 0, end: favourites.length, total: favourites.length }
        };
        break;
      case 'Favourites.AddFavourite': {
        const fav = body.params as Favourite;
        if (toggles) {
          const i = favourites.findIndex(f => f.path === fav.path);
          if (i >= 0) {
            favourites.splice(i, 1);
          } else {
            favourites.push(fav);
          }
        }
        result = 'OK';
        break;
      }
    }
    return { ok: true, status: 200, json: async () => ({ result }) } as Response;
  }) as FetchFn;

  return {
    kodi: new KodiClient({ url: 'http://kodi/jsonrpc' }, { fetchFn }),
    sent,
    favourites
  };
}

const writes = (sent: SentCall[]): SentCall[] =>
  sent.filter(c => c.method === 'Favourites.AddFavourite');

const SONG = {
  title: 'Angel Eléctrico',
  file: '/media/Soda Stereo/08 Angel Eléctrico.flac',
  thumbnail: 'image://cover.jpg/'
};

// -- favouriteCurrent ------------------------------------------------------

test('favouriteCurrent: marca lo que suena con título, ruta y carátula', async () => {
  const { kodi, sent, favourites } = fakeKodi({ playing: SONG });

  const msg = await favouriteCurrent(kodi);

  assert.match(msg, /Marcado como favorito: Angel Eléctrico/);
  assert.deepEqual(writes(sent).map(c => c.params), [
    {
      title: 'Angel Eléctrico',
      type: 'media',
      path: SONG.file,
      thumbnail: SONG.thumbnail
    }
  ]);
  assert.equal(favourites.length, 1);
});

test('favouriteCurrent: si YA es favorito no escribe (AddFavourite lo quitaría)', async () => {
  const { kodi, sent, favourites } = fakeKodi({
    playing: SONG,
    favourites: [{ title: 'Angel Eléctrico', type: 'media', path: SONG.file }]
  });

  const msg = await favouriteCurrent(kodi);

  assert.match(msg, /Ya era favorito/);
  assert.equal(writes(sent).length, 0);
  assert.equal(favourites.length, 1, 'el favorito sigue ahí');
});

test('favouriteCurrent dos veces seguidas: queda favorito, no se alterna', async () => {
  const { kodi, favourites } = fakeKodi({ playing: SONG });

  await favouriteCurrent(kodi);
  await favouriteCurrent(kodi);

  assert.equal(favourites.length, 1);
});

test('favouriteCurrent: sin carátula no manda la clave thumbnail', async () => {
  const { kodi, sent } = fakeKodi({
    playing: { title: 'Tema', file: '/m/tema.flac' }
  });

  await favouriteCurrent(kodi);

  assert.equal('thumbnail' in (writes(sent)[0].params as object), false);
});

test('favouriteCurrent: usa label si el item no trae title', async () => {
  const { kodi, sent } = fakeKodi({
    playing: { label: 'Etiqueta', file: '/m/x.flac' }
  });

  await favouriteCurrent(kodi);

  assert.equal((writes(sent)[0].params as { title: string }).title, 'Etiqueta');
});

test('favouriteCurrent: sin reproductor activo no escribe nada', async () => {
  const { kodi, sent } = fakeKodi({ playing: null });

  const msg = await favouriteCurrent(kodi);

  assert.match(msg, /nada reproduciéndose/i);
  assert.equal(writes(sent).length, 0);
});

test('favouriteCurrent: item sin ruta no se guarda (no sería reproducible)', async () => {
  const { kodi, sent } = fakeKodi({ playing: { title: 'Sin ruta' } });

  const msg = await favouriteCurrent(kodi);

  assert.match(msg, /sin título o ruta|no tiene título o ruta/i);
  assert.equal(writes(sent).length, 0);
});

test('favouriteCurrent: si Kodi acepta pero no guarda, falla en vez de mentir', async () => {
  const { kodi } = fakeKodi({ playing: SONG, toggles: false });

  await assert.rejects(favouriteCurrent(kodi), /no aparece en favoritos/);
});

// -- unfavouriteCurrent ----------------------------------------------------

test('unfavouriteCurrent: quita un favorito reenviando sus propios datos', async () => {
  const stored: Favourite = {
    title: 'Angel Eléctrico',
    type: 'media',
    path: SONG.file,
    thumbnail: SONG.thumbnail
  };
  const { kodi, sent, favourites } = fakeKodi({
    playing: SONG,
    favourites: [stored]
  });

  const msg = await unfavouriteCurrent(kodi);

  assert.match(msg, /Quitado de favoritos: Angel Eléctrico/);
  assert.deepEqual(writes(sent).map(c => c.params), [stored]);
  assert.equal(favourites.length, 0);
});

test('unfavouriteCurrent: si NO era favorito no escribe (AddFavourite lo añadiría)', async () => {
  const { kodi, sent, favourites } = fakeKodi({ playing: SONG });

  const msg = await unfavouriteCurrent(kodi);

  assert.match(msg, /No estaba en favoritos/);
  assert.equal(writes(sent).length, 0);
  assert.equal(favourites.length, 0, 'no se creó ningún favorito');
});

test('unfavouriteCurrent: sin reproductor activo no escribe nada', async () => {
  const { kodi, sent } = fakeKodi({ playing: null });

  const msg = await unfavouriteCurrent(kodi);

  assert.match(msg, /nada reproduciéndose/i);
  assert.equal(writes(sent).length, 0);
});

test('unfavouriteCurrent: si Kodi acepta pero no quita, falla en vez de mentir', async () => {
  const { kodi } = fakeKodi({
    playing: SONG,
    favourites: [{ title: 'Angel Eléctrico', type: 'media', path: SONG.file }],
    toggles: false
  });

  await assert.rejects(unfavouriteCurrent(kodi), /sigue en favoritos/);
});

test('marcar y quitar son inversos: marcar, quitar, marcar', async () => {
  const { kodi, favourites } = fakeKodi({ playing: SONG });

  await favouriteCurrent(kodi);
  assert.equal(favourites.length, 1);
  await unfavouriteCurrent(kodi);
  assert.equal(favourites.length, 0);
  await favouriteCurrent(kodi);
  assert.equal(favourites.length, 1);
});

// -- listFavourites --------------------------------------------------------

test('listFavourites: devuelve items y total', async () => {
  const { kodi } = fakeKodi({
    playing: null,
    favourites: [{ title: 'Tema', type: 'media', path: '/m/tema.flac' }]
  });

  const res = await listFavourites(kodi);

  assert.equal(res.total, 1);
  assert.equal(res.items[0].title, 'Tema');
});

test('listFavourites: con cero favoritos Kodi devuelve null y sale lista vacía', async () => {
  const { kodi } = fakeKodi({ playing: null });

  assert.deepEqual(await listFavourites(kodi), { items: [], total: 0 });
});
