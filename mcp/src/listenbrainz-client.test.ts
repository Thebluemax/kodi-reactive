import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  ListenBrainzClient,
  ListenBrainzError
} from './listenbrainz-client.js';
import type { FetchFn } from './kodi-client.js';
import type { ListenBrainzConfig } from './config.js';

interface CapturedCall {
  url: string;
  init: RequestInit;
}

interface FakeResponse {
  status?: number;
  body?: unknown;
  headers?: Record<string, string>;
}

/** `fetch` falso: registra cada llamada y responde con lo indicado. */
function fakeFetch(
  response: () => FakeResponse,
  calls: CapturedCall[]
): FetchFn {
  return (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    const r = response();
    const status = r.status ?? 200;
    const headers = new Headers(r.headers ?? {});
    return {
      ok: status >= 200 && status < 300,
      status,
      headers,
      json: async () => r.body,
      text: async () =>
        typeof r.body === 'string' ? r.body : JSON.stringify(r.body ?? '')
    } as unknown as Response;
  }) as FetchFn;
}

const BASE: ListenBrainzConfig = {
  apiUrl: 'https://api.listenbrainz.org',
  userAgent: 'test-agent/1.0 ( mail@example.org )'
};

/** Deps que anulan el throttle real (reloj y espera inyectados). */
function fastDeps(fetchFn: FetchFn, sleeps: number[] = []) {
  return {
    fetchFn,
    now: () => 1_000,
    sleep: async (ms: number) => {
      sleeps.push(ms);
    }
  };
}

test('lectura (GET): no manda Authorization y sí User-Agent', async () => {
  const calls: CapturedCall[] = [];
  const client = new ListenBrainzClient(
    { ...BASE, token: 'lb-token' },
    fastDeps(fakeFetch(() => ({ body: { ok: true } }), calls))
  );

  await client.get('/1/stats/user/maxi/artists', { range: 'week' });

  const headers = calls[0].init.headers as Record<string, string>;
  assert.equal(calls[0].init.method, 'GET');
  assert.equal(headers['Authorization'], undefined);
  assert.equal(headers['User-Agent'], 'test-agent/1.0 ( mail@example.org )');
  assert.ok(calls[0].url.includes('range=week'));
});

test('escritura (POST con auth): manda Authorization Token y User-Agent', async () => {
  const calls: CapturedCall[] = [];
  const client = new ListenBrainzClient(
    { ...BASE, token: 'lb-token' },
    fastDeps(fakeFetch(() => ({ body: { status: 'ok' } }), calls))
  );

  await client.post('/1/feedback/recording-feedback', {
    recording_mbid: 'abc',
    score: 1
  });

  const headers = calls[0].init.headers as Record<string, string>;
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(headers['Authorization'], 'Token lb-token');
  assert.equal(headers['User-Agent'], 'test-agent/1.0 ( mail@example.org )');
  assert.equal(headers['Content-Type'], 'application/json');
});

test('escritura sin token: lanza nombrando LISTENBRAINZ_TOKEN y no emite HTTP', async () => {
  const calls: CapturedCall[] = [];
  const client = new ListenBrainzClient(
    BASE, // sin token
    fastDeps(fakeFetch(() => ({ body: {} }), calls))
  );

  await assert.rejects(
    () => client.post('/1/playlist/create', { title: 'x' }),
    (err: unknown) =>
      err instanceof ListenBrainzError && /LISTENBRAINZ_TOKEN/.test(err.message)
  );
  assert.equal(calls.length, 0, 'no se emitió ninguna petición');
});

test('204 No Content se traduce a null', async () => {
  const calls: CapturedCall[] = [];
  const client = new ListenBrainzClient(
    BASE,
    fastDeps(fakeFetch(() => ({ status: 204 }), calls))
  );

  const result = await client.get('/1/stats/user/maxi/artists', {
    range: 'all_time'
  });
  assert.equal(result, null);
});

test('throttle: dos llamadas seguidas respetan el intervalo mínimo', async () => {
  const calls: CapturedCall[] = [];
  const sleeps: number[] = [];
  const client = new ListenBrainzClient(
    BASE,
    fastDeps(fakeFetch(() => ({ body: {} }), calls), sleeps)
  );

  await client.get('/1/a');
  await client.get('/1/b');

  // La primera no espera; la segunda espera el intervalo por defecto (1000 ms).
  assert.deepEqual(sleeps, [1_000]);
  assert.equal(calls.length, 2);
});

test('error 401 se reporta como fallo de autenticación', async () => {
  const client = new ListenBrainzClient(
    { ...BASE, token: 'mala' },
    fastDeps(fakeFetch(() => ({ status: 401, body: { error: 'Invalid token' } }), []))
  );

  await assert.rejects(
    () => client.post('/1/playlist/create', { title: 'x' }),
    (err: unknown) =>
      err instanceof ListenBrainzError &&
      err.status === 401 &&
      /autenticación/i.test(err.message)
  );
});

test('error 429 se reporta como límite de peticiones', async () => {
  const client = new ListenBrainzClient(
    BASE,
    fastDeps(fakeFetch(() => ({ status: 429, body: { error: 'Rate limit' } }), []))
  );

  await assert.rejects(
    () => client.get('/1/a'),
    (err: unknown) =>
      err instanceof ListenBrainzError &&
      err.status === 429 &&
      /límite de peticiones/i.test(err.message)
  );
});

test('hasToken refleja si hay token configurado', () => {
  assert.equal(new ListenBrainzClient(BASE).hasToken(), false);
  assert.equal(
    new ListenBrainzClient({ ...BASE, token: 't' }).hasToken(),
    true
  );
});
