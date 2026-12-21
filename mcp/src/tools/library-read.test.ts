import { test } from 'node:test';
import assert from 'node:assert/strict';

import { KodiClient, type FetchFn } from '../kodi-client.js';
import {
  listSongs,
  listAlbums,
  listMovies,
  listSeasons,
  listVideoGenres,
  slimItem
} from './library-read.js';

interface SentCall {
  method: string;
  params: Record<string, unknown>;
}

function stubKodi(
  results: Record<string, unknown>,
  sent: SentCall[] = []
): { kodi: KodiClient; sent: SentCall[] } {
  const fetchFn: FetchFn = (async (_url: unknown, init?: RequestInit) => {
    const body = JSON.parse(init!.body as string) as {
      method: string;
      params: Record<string, unknown>;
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

test('listSongs con género Pop compone el filtro JSON-RPC esperado', async () => {
  const { kodi, sent } = stubKodi({
    'AudioLibrary.GetSongs': {
      songs: [{ songid: 1, title: 'Tema pop' }],
      limits: { total: 1 }
    }
  });

  const res = await listSongs(kodi, { genre: 'Pop' });

  const call = sent.find(c => c.method === 'AudioLibrary.GetSongs');
  assert.deepEqual(call?.params['filter'], {
    field: 'genre',
    operator: 'is',
    value: 'Pop'
  });
  assert.equal(res.total, 1);
  assert.equal((res.items[0] as { title: string }).title, 'Tema pop');
});

test('listSongs por artistid usa el shortcut de id (rápido), no el nombre', async () => {
  const { kodi, sent } = stubKodi({
    'AudioLibrary.GetSongs': { songs: [], limits: { total: 137 } }
  });

  await listSongs(kodi, { artistid: 1506 });

  assert.deepEqual(sent[0].params['filter'], { artistid: 1506 });
  // No pide la propiedad 'artist' (join lento) por defecto.
  assert.equal((sent[0].params['properties'] as string[]).includes('artist'), false);
});

test('listSongs: el id tiene prioridad sobre el filtro por texto', async () => {
  const { kodi, sent } = stubKodi({
    'AudioLibrary.GetSongs': { songs: [], limits: { total: 0 } }
  });

  await listSongs(kodi, { artistid: 1506, genre: 'Pop', artist: 'otro' });

  assert.deepEqual(sent[0].params['filter'], { artistid: 1506 });
});

test('listSongs con varios filtros los combina con and', async () => {
  const { kodi, sent } = stubKodi({
    'AudioLibrary.GetSongs': { songs: [], limits: { total: 0 } }
  });

  await listSongs(kodi, { genre: 'Pop', search: 'amor' });

  const filter = sent[0].params['filter'] as { and: unknown[] };
  assert.deepEqual(filter, {
    and: [
      { field: 'genre', operator: 'is', value: 'Pop' },
      { field: 'title', operator: 'contains', value: 'amor' }
    ]
  });
});

test('listSongs: orden por defecto "track" ascendente', async () => {
  const { kodi, sent } = stubKodi({
    'AudioLibrary.GetSongs': { songs: [], limits: { total: 0 } }
  });

  await listSongs(kodi, { genre: 'Pop' });

  assert.deepEqual(sent[0].params['sort'], {
    method: 'track',
    order: 'ascending'
  });
});

test('listSongs: sort explícito (random) para un mix pop', async () => {
  const { kodi, sent } = stubKodi({
    'AudioLibrary.GetSongs': { songs: [], limits: { total: 0 } }
  });

  await listSongs(kodi, { genre: 'Pop', sort: 'random' });

  assert.equal(
    (sent[0].params['sort'] as { method: string }).method,
    'random'
  );
});

test('paginación: offset/limit producen limits {start, end}', async () => {
  const { kodi, sent } = stubKodi({
    'AudioLibrary.GetSongs': { songs: [], limits: { total: 0 } }
  });

  await listSongs(kodi, { offset: 20, limit: 10 });

  assert.deepEqual(sent[0].params['limits'], { start: 20, end: 30 });
});

test('sin filtros no incluye la clave filter', async () => {
  const { kodi, sent } = stubKodi({
    'AudioLibrary.GetAlbums': { albums: [], limits: { total: 0 } }
  });

  await listAlbums(kodi, {});

  assert.equal('filter' in sent[0].params, false);
});

test('listMovies usa VideoLibrary.GetMovies y filtra por género', async () => {
  const { kodi, sent } = stubKodi({
    'VideoLibrary.GetMovies': {
      movies: [{ movieid: 7, title: 'Peli' }],
      limits: { total: 1 }
    }
  });

  const res = await listMovies(kodi, { genre: 'Comedy' });

  assert.equal(sent[0].method, 'VideoLibrary.GetMovies');
  assert.deepEqual(sent[0].params['filter'], {
    field: 'genre',
    operator: 'is',
    value: 'Comedy'
  });
  assert.equal(res.total, 1);
});

test('listSeasons pasa el tvshowid', async () => {
  const { kodi, sent } = stubKodi({
    'VideoLibrary.GetSeasons': { seasons: [], limits: { total: 0 } }
  });

  await listSeasons(kodi, 42, {});

  assert.equal(sent[0].params['tvshowid'], 42);
});

test('listVideoGenres pasa el tipo', async () => {
  const { kodi, sent } = stubKodi({
    'VideoLibrary.GetGenres': { genres: [{ genreid: 1, label: 'Drama' }] }
  });

  const res = await listVideoGenres(kodi, 'movie');

  assert.equal(sent[0].params['type'], 'movie');
  assert.equal(res.total, 1);
});

// -- Menos tokens por respuesta (#306) ----------------------------------------

test('slimItem quita type y el label que repite el título', () => {
  assert.deepEqual(
    slimItem({ songid: 1, title: 'Tema', label: 'Tema', type: 'song', track: 3 }),
    { songid: 1, title: 'Tema', track: 3 }
  );
});

test('slimItem quita el label que repite el nombre del artista', () => {
  assert.deepEqual(
    slimItem({ artistid: 9, artist: 'Spinetta', label: 'Spinetta', type: 'artist' }),
    { artistid: 9, artist: 'Spinetta' }
  );
});

test('slimItem conserva el label cuando es el único nombre (géneros) o aporta algo (temporadas)', () => {
  assert.deepEqual(slimItem({ genreid: 4, label: 'Rock' }), { genreid: 4, label: 'Rock' });
  assert.deepEqual(
    slimItem({ season: 1, showtitle: 'Serie', label: 'Temporada 1', type: 'season' }),
    { label: 'Temporada 1', season: 1, showtitle: 'Serie' }
  );
});

test('slimItem deja pasar lo que no es un objeto', () => {
  assert.equal(slimItem(null), null);
  assert.equal(slimItem('texto'), 'texto');
});

test('las listas devuelven los items sin label ni type redundantes', async () => {
  const { kodi } = stubKodi({
    'AudioLibrary.GetSongs': {
      songs: [{ songid: 1, title: 'Tema', label: 'Tema', type: 'song', file: '/a.mp3' }],
      limits: { total: 1 }
    }
  });

  const res = await listSongs(kodi, {});

  assert.deepEqual(res.items, [{ songid: 1, title: 'Tema', file: '/a.mp3' }]);
});
