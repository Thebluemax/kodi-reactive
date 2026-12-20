import { test } from 'node:test';
import assert from 'node:assert/strict';

import { KodiClient, type FetchFn } from './kodi-client.js';
import type { KodiConfig } from './config.js';

interface CapturedCall {
  url: string;
  init: RequestInit;
}

/** `fetch` falso: registra cada llamada y responde con el cuerpo dado. */
function fakeFetch(
  bodyFor: () => unknown,
  calls: CapturedCall[],
  status = 200
): FetchFn {
  return (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => bodyFor()
    } as Response;
  }) as FetchFn;
}

const KODI: KodiConfig = { url: 'http://kodi:8080/jsonrpc' };

test('query compone la petición JSON-RPC correcta y la postea a la URL', async () => {
  const calls: CapturedCall[] = [];
  const client = new KodiClient(KODI, {
    fetchFn: fakeFetch(() => ({ result: { ok: true } }), calls)
  });

  await client.query('Player.GetActivePlayers', [1, ['title']]);

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'http://kodi:8080/jsonrpc');
  assert.equal(calls[0].init.method, 'POST');

  const sent = JSON.parse(calls[0].init.body as string);
  assert.equal(sent.jsonrpc, '2.0');
  assert.equal(sent.method, 'Player.GetActivePlayers');
  assert.deepEqual(sent.params, [1, ['title']]);
  assert.equal(sent.id, 1);
});

test('el id se incrementa en cada llamada', async () => {
  const calls: CapturedCall[] = [];
  const client = new KodiClient(KODI, {
    fetchFn: fakeFetch(() => ({ result: 1 }), calls)
  });

  await client.query('A.One');
  await client.query('B.Two');

  assert.equal(JSON.parse(calls[0].init.body as string).id, 1);
  assert.equal(JSON.parse(calls[1].init.body as string).id, 2);
});

test('sin params no incluye la clave params', async () => {
  const calls: CapturedCall[] = [];
  const client = new KodiClient(KODI, {
    fetchFn: fakeFetch(() => ({ result: 1 }), calls)
  });

  await client.query('A.One');

  const sent = JSON.parse(calls[0].init.body as string);
  assert.equal('params' in sent, false);
});

test('con credenciales envía cabecera Authorization Basic', async () => {
  const calls: CapturedCall[] = [];
  const client = new KodiClient(
    { url: KODI.url, user: 'kodi', pass: 'clave' },
    { fetchFn: fakeFetch(() => ({ result: 1 }), calls) }
  );

  await client.query('A.One');

  const headers = calls[0].init.headers as Record<string, string>;
  const expected = 'Basic ' + Buffer.from('kodi:clave').toString('base64');
  assert.equal(headers['Authorization'], expected);
});

test('sin credenciales no envía cabecera Authorization', async () => {
  const calls: CapturedCall[] = [];
  const client = new KodiClient(KODI, {
    fetchFn: fakeFetch(() => ({ result: 1 }), calls)
  });

  await client.query('A.One');

  const headers = calls[0].init.headers as Record<string, string>;
  assert.equal('Authorization' in headers, false);
});

test('el sufijo del mando se añade a la URL', async () => {
  const calls: CapturedCall[] = [];
  const client = new KodiClient(KODI, {
    fetchFn: fakeFetch(() => ({ result: 1 }), calls)
  });

  await client.command('Input.Up', undefined, { urlSuffix: '?mediaplayer' });

  assert.equal(calls[0].url, 'http://kodi:8080/jsonrpc?mediaplayer');
});

test('respuesta con error: lanza con mensaje y código de Kodi', async () => {
  const calls: CapturedCall[] = [];
  const client = new KodiClient(KODI, {
    fetchFn: fakeFetch(
      () => ({ error: { code: -32601, message: 'Method not found' } }),
      calls
    )
  });

  await assert.rejects(client.query('No.Existe'), (err: Error) => {
    assert.match(err.message, /Method not found/);
    assert.match(err.message, /-32601/);
    return true;
  });
});

test('command con respuesta OK no lanza', async () => {
  const calls: CapturedCall[] = [];
  const client = new KodiClient(KODI, {
    fetchFn: fakeFetch(() => ({ result: 'OK' }), calls)
  });

  await assert.doesNotReject(client.command('Application.SetMute', [true]));
});

test('HTTP no-2xx: lanza nombrando el estado', async () => {
  const calls: CapturedCall[] = [];
  const client = new KodiClient(KODI, {
    fetchFn: fakeFetch(() => ({}), calls, 500)
  });

  await assert.rejects(client.query('A.One'), /HTTP 500/);
});

test('timeout de fetch: lanza mensaje de tiempo de espera con el método', async () => {
  const timeoutFetch: FetchFn = (async () => {
    const err = new Error('The operation timed out');
    err.name = 'TimeoutError';
    throw err;
  }) as FetchFn;

  const client = new KodiClient(KODI, { fetchFn: timeoutFetch, timeoutMs: 5 });

  await assert.rejects(client.query('Slow.Method'), (err: Error) => {
    assert.match(err.message, /tiempo de espera/);
    assert.match(err.message, /Slow\.Method/);
    return true;
  });
});

test('timeoutMs inválido (0, negativo, no entero): lanza nombrando el parámetro', () => {
  for (const bad of [0, -1, 1.5, Number.NaN]) {
    assert.throws(
      () => new KodiClient(KODI, { timeoutMs: bad }),
      /timeoutMs/,
      `timeoutMs=${bad} debería lanzar`
    );
  }
});

test('respuesta 2xx no-JSON: lanza error con contexto de método', async () => {
  const badJsonFetch: FetchFn = (async () => {
    return {
      ok: true,
      status: 200,
      json: async () => {
        throw new SyntaxError('Unexpected token < in JSON');
      }
    } as unknown as Response;
  }) as FetchFn;

  const client = new KodiClient(KODI, { fetchFn: badJsonFetch });

  await assert.rejects(client.query('A.One'), (err: Error) => {
    assert.match(err.message, /no es JSON válido/);
    assert.match(err.message, /A\.One/);
    return true;
  });
});
