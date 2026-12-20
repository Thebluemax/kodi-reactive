import { test } from 'node:test';
import assert from 'node:assert/strict';

import { KodiClient, type FetchFn } from '../kodi-client.js';
import { cleanLibrary, scanLibrary } from './maintenance.js';

interface SentCall {
  method: string;
  params: unknown;
}

function stubKodi(sent: SentCall[] = []): { kodi: KodiClient; sent: SentCall[] } {
  const fetchFn: FetchFn = (async (_url: unknown, init?: RequestInit) => {
    const body = JSON.parse(init!.body as string) as {
      method: string;
      params?: unknown;
    };
    sent.push({ method: body.method, params: body.params });
    // Las órdenes de mantenimiento responden "OK" y siguen en segundo plano.
    return { ok: true, status: 200, json: async () => ({ result: 'OK' }) } as Response;
  }) as FetchFn;

  return { kodi: new KodiClient({ url: 'http://kodi/jsonrpc' }, { fetchFn }), sent };
}

test('scanLibrary audio emite AudioLibrary.Scan sin parámetros', async () => {
  const { kodi, sent } = stubKodi();

  const msg = await scanLibrary(kodi, 'audio');

  assert.deepEqual(sent, [{ method: 'AudioLibrary.Scan', params: undefined }]);
  assert.match(msg, /audio/);
  assert.match(msg, /iniciado/);
});

test('scanLibrary video emite VideoLibrary.Scan', async () => {
  const { kodi, sent } = stubKodi();

  await scanLibrary(kodi, 'video');

  assert.deepEqual(
    sent.map(c => c.method),
    ['VideoLibrary.Scan']
  );
});

test('cleanLibrary con confirmación emite el Clean de su biblioteca', async () => {
  const { kodi, sent } = stubKodi();

  await cleanLibrary(kodi, 'audio', true);
  await cleanLibrary(kodi, 'video', true);

  assert.deepEqual(
    sent.map(c => c.method),
    ['AudioLibrary.Clean', 'VideoLibrary.Clean']
  );
});

test('cleanLibrary sin confirmación NO llega a Kodi y explica por qué', async () => {
  const { kodi, sent } = stubKodi();

  await assert.rejects(
    cleanLibrary(kodi, 'audio', false),
    /confirm=true.*fuentes están montadas/s
  );
  await assert.rejects(cleanLibrary(kodi, 'video', undefined as unknown as boolean));

  assert.equal(sent.length, 0, 'no se mandó ninguna orden a Kodi');
});

test('cleanLibrary: solo el booleano true confirma (no vale un valor "verdadero")', async () => {
  const { kodi, sent } = stubKodi();

  await assert.rejects(cleanLibrary(kodi, 'audio', 'true' as unknown as boolean));
  await assert.rejects(cleanLibrary(kodi, 'audio', 1 as unknown as boolean));

  assert.equal(sent.length, 0);
});
