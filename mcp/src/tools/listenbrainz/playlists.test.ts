import { test } from 'node:test';
import assert from 'node:assert/strict';

import { ListenBrainzClient, ListenBrainzError } from '../../listenbrainz-client.js';
import type { FetchFn } from '../../kodi-client.js';
import type { ListenBrainzConfig } from '../../config.js';
import {
  buildJspf,
  userPlaylists,
  getPlaylist,
  createPlaylist,
  addToPlaylist,
  removeFromPlaylist,
  deletePlaylist
} from './playlists.js';

const CFG: ListenBrainzConfig = {
  apiUrl: 'https://api.listenbrainz.org',
  userAgent: 'test/1.0'
};

interface Call {
  url: string;
  method?: string;
  body?: unknown;
}

function clientOf(
  token: string | undefined,
  response: () => { status?: number; body?: unknown }
): { lb: ListenBrainzClient; calls: Call[] } {
  const calls: Call[] = [];
  const fetchFn = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({
      url: String(url),
      method: init?.method,
      body: init?.body ? JSON.parse(init.body as string) : undefined
    });
    const r = response();
    const status = r.status ?? 200;
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: new Headers(),
      json: async () => r.body,
      text: async () => JSON.stringify(r.body ?? '')
    } as unknown as Response;
  }) as FetchFn;

  const lb = new ListenBrainzClient(
    { ...CFG, token },
    { fetchFn, now: () => 0, sleep: async () => {} }
  );
  return { lb, calls };
}

test('buildJspf arma título, visibilidad y grabaciones', () => {
  const jspf = buildJspf({
    title: 'Mi lista',
    recordingMbids: ['m1', 'm2'],
    isPublic: false
  }) as { playlist: Record<string, unknown> };

  assert.equal(jspf.playlist['title'], 'Mi lista');
  assert.deepEqual(jspf.playlist['track'], [
    { identifier: 'https://musicbrainz.org/recording/m1' },
    { identifier: 'https://musicbrainz.org/recording/m2' }
  ]);
  assert.ok(jspf.playlist['extension']);
});

test('userPlaylists: GET sin token al endpoint del usuario', async () => {
  const { lb, calls } = clientOf(undefined, () => ({ body: { playlists: [] } }));
  await userPlaylists(lb, 'maxi', 10, 0);

  assert.equal(calls[0].method, 'GET');
  assert.ok(calls[0].url.includes('/1/user/maxi/playlists'));
  assert.ok(calls[0].url.includes('count=10'));
});

test('getPlaylist: GET por MBID con fetch_metadata', async () => {
  const { lb, calls } = clientOf(undefined, () => ({ body: { playlist: {} } }));
  await getPlaylist(lb, 'pl-mbid', false);

  assert.ok(calls[0].url.includes('/1/playlist/pl-mbid'));
  assert.ok(calls[0].url.includes('fetch_metadata=false'));
});

test('createPlaylist: POST con token y JSPF, devuelve MBID', async () => {
  const { lb, calls } = clientOf('tok', () => ({
    body: { status: 'ok', playlist_mbid: 'nuevo-mbid' }
  }));
  const res = (await createPlaylist(lb, 'Lista', ['r1'])) as {
    playlist_mbid: string;
  };

  assert.equal(calls[0].method, 'POST');
  assert.ok(calls[0].url.endsWith('/1/playlist/create'));
  const body = calls[0].body as { playlist: { title: string; track: unknown[] } };
  assert.equal(body.playlist.title, 'Lista');
  assert.equal(body.playlist.track.length, 1);
  assert.equal(res.playlist_mbid, 'nuevo-mbid');
});

test('createPlaylist sin token: falla nombrando LISTENBRAINZ_TOKEN, sin HTTP', async () => {
  const { lb, calls } = clientOf(undefined, () => ({ body: {} }));
  await assert.rejects(
    () => createPlaylist(lb, 'Lista'),
    (e: unknown) => e instanceof ListenBrainzError && /LISTENBRAINZ_TOKEN/.test(e.message)
  );
  assert.equal(calls.length, 0);
});

test('addToPlaylist: POST a item/add con las grabaciones', async () => {
  const { lb, calls } = clientOf('tok', () => ({ body: { status: 'ok' } }));
  await addToPlaylist(lb, 'pl', ['r1', 'r2']);

  assert.ok(calls[0].url.endsWith('/1/playlist/pl/item/add'));
  const body = calls[0].body as { playlist: { track: unknown[] } };
  assert.equal(body.playlist.track.length, 2);
});

test('addToPlaylist con offset: POST a item/add/{offset}', async () => {
  const { lb, calls } = clientOf('tok', () => ({ body: { status: 'ok' } }));
  await addToPlaylist(lb, 'pl', ['r1'], 3);
  assert.ok(calls[0].url.endsWith('/1/playlist/pl/item/add/3'));
});

test('removeFromPlaylist: POST a item/delete con index y count', async () => {
  const { lb, calls } = clientOf('tok', () => ({ status: 200, body: { status: 'ok' } }));
  await removeFromPlaylist(lb, 'pl', 2, 3);

  assert.ok(calls[0].url.endsWith('/1/playlist/pl/item/delete'));
  assert.deepEqual(calls[0].body, { index: 2, count: 3 });
});

test('deletePlaylist: POST a /delete', async () => {
  const { lb, calls } = clientOf('tok', () => ({ status: 200, body: { status: 'ok' } }));
  await deletePlaylist(lb, 'pl');
  assert.ok(calls[0].url.endsWith('/1/playlist/pl/delete'));
});
