import { test } from 'node:test';
import assert from 'node:assert/strict';

import { ListenBrainzClient } from '../../listenbrainz-client.js';
import type { FetchFn } from '../../kodi-client.js';
import type { ListenBrainzConfig } from '../../config.js';
import {
  topArtists,
  topReleases,
  topRecordings,
  listeningActivity,
  listens
} from './stats.js';

const CFG: ListenBrainzConfig = {
  apiUrl: 'https://api.listenbrainz.org',
  userAgent: 'test/1.0'
};

function clientOf(response: () => { status?: number; body?: unknown }): {
  lb: ListenBrainzClient;
  urls: string[];
} {
  const urls: string[] = [];
  const fetchFn = (async (url: string | URL | Request) => {
    urls.push(String(url));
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

  const lb = new ListenBrainzClient(CFG, {
    fetchFn,
    now: () => 0,
    sleep: async () => {}
  });
  return { lb, urls };
}

test('topArtists pega al endpoint de artistas con range y count', async () => {
  const { lb, urls } = clientOf(() => ({ body: { payload: { artists: [] } } }));
  const data = await topArtists(lb, 'maxi', 'week', 10);

  assert.ok(urls[0].includes('/1/stats/user/maxi/artists'));
  assert.ok(urls[0].includes('range=week'));
  assert.ok(urls[0].includes('count=10'));
  assert.deepEqual(data, { artists: [] });
});

test('topReleases y topRecordings usan su propio endpoint', async () => {
  const a = clientOf(() => ({ body: { payload: { releases: [] } } }));
  await topReleases(a.lb, 'maxi', 'month');
  assert.ok(a.urls[0].includes('/releases'));

  const b = clientOf(() => ({ body: { payload: { recordings: [] } } }));
  await topRecordings(b.lb, 'maxi', 'year');
  assert.ok(b.urls[0].includes('/recordings'));
});

test('listeningActivity pega a listening-activity', async () => {
  const { lb, urls } = clientOf(() => ({
    body: { payload: { listening_activity: [] } }
  }));
  await listeningActivity(lb, 'maxi', 'all_time');
  assert.ok(urls[0].includes('/listening-activity'));
  assert.ok(urls[0].includes('range=all_time'));
});

test('rango aún no calculado (204) se reporta como "sin datos"', async () => {
  const { lb } = clientOf(() => ({ status: 204 }));
  const data = await topArtists(lb, 'maxi', 'week');
  assert.match(String(data), /sin datos/i);
});

test('listens pagina hacia atrás con max_ts', async () => {
  const { lb, urls } = clientOf(() => ({ body: { payload: { listens: [] } } }));
  await listens(lb, 'maxi', 25, 1_700_000_000);

  assert.ok(urls[0].includes('/1/user/maxi/listens'));
  assert.ok(urls[0].includes('count=25'));
  assert.ok(urls[0].includes('max_ts=1700000000'));
});

test('usuario con caracteres especiales se escapa en la URL', async () => {
  const { lb, urls } = clientOf(() => ({ body: { payload: {} } }));
  await topArtists(lb, 'a b', 'week');
  assert.ok(urls[0].includes('/1/stats/user/a%20b/artists'));
});
