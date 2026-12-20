import { test } from 'node:test';
import assert from 'node:assert/strict';

import { KodiClient, type FetchFn } from '../kodi-client.js';
import { sendInput } from './remote.js';

interface SentCall {
  url: string;
  method: string;
}

function stubKodi(sent: SentCall[] = []): { kodi: KodiClient; sent: SentCall[] } {
  const fetchFn: FetchFn = (async (url: unknown, init?: RequestInit) => {
    const body = JSON.parse(init!.body as string) as { method: string };
    sent.push({ url: String(url), method: body.method });
    return { ok: true, status: 200, json: async () => ({ result: 'OK' }) } as Response;
  }) as FetchFn;
  return { kodi: new KodiClient({ url: 'http://kodi/jsonrpc' }, { fetchFn }), sent };
}

test('sendInput emite el método Input.* por el canal del mando (?mediaplayer)', async () => {
  const { kodi, sent } = stubKodi();

  await sendInput(kodi, 'Input.Up');

  assert.equal(sent[0].method, 'Input.Up');
  assert.equal(sent[0].url, 'http://kodi/jsonrpc?mediaplayer');
});

test('cada acción del mando usa su propio método y el sufijo del mando', async () => {
  const { kodi, sent } = stubKodi();

  for (const m of ['Input.Down', 'Input.Select', 'Input.Back', 'Input.Home']) {
    await sendInput(kodi, m);
  }

  assert.deepEqual(
    sent.map(c => c.method),
    ['Input.Down', 'Input.Select', 'Input.Back', 'Input.Home']
  );
  assert.ok(sent.every(c => c.url.endsWith('?mediaplayer')));
});
