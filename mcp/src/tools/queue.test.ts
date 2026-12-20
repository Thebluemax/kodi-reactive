import { test } from 'node:test';
import assert from 'node:assert/strict';

import { KodiClient, type FetchFn } from '../kodi-client.js';
import {
  buildItem,
  playItem,
  playlistAdd,
  playlistClear,
  playlistRemove,
  playSongs,
  AUDIO_PLAYLIST
} from './queue.js';

interface SentCall {
  method: string;
  params: Record<string, unknown>;
}

function stubKodi(sent: SentCall[] = []): { kodi: KodiClient; sent: SentCall[] } {
  const fetchFn: FetchFn = (async (_url: unknown, init?: RequestInit) => {
    const body = JSON.parse(init!.body as string) as {
      method: string;
      params: Record<string, unknown>;
    };
    sent.push({ method: body.method, params: body.params });
    // Las órdenes de Kodi responden "OK".
    return { ok: true, status: 200, json: async () => ({ result: 'OK' }) } as Response;
  }) as FetchFn;

  return { kodi: new KodiClient({ url: 'http://kodi/jsonrpc' }, { fetchFn }), sent };
}

test('buildItem: exige exactamente una clave', () => {
  assert.deepEqual(buildItem({ albumid: 5 }), { albumid: 5 });
  assert.throws(() => buildItem({}), /exactamente un item/);
  assert.throws(() => buildItem({ songid: 1, albumid: 2 }), /exactamente un item/);
});

test('playItem por albumid emite Player.Open {item:{albumid}}', async () => {
  const { kodi, sent } = stubKodi();

  await playItem(kodi, { albumid: 12 });

  assert.equal(sent[0].method, 'Player.Open');
  assert.deepEqual(sent[0].params['item'], { albumid: 12 });
});

test('playlistAdd emite Playlist.Add con los items', async () => {
  const { kodi, sent } = stubKodi();

  await playlistAdd(kodi, AUDIO_PLAYLIST, [{ songid: 1 }, { songid: 2 }]);

  assert.equal(sent[0].method, 'Playlist.Add');
  assert.equal(sent[0].params['playlistid'], AUDIO_PLAYLIST);
  assert.deepEqual(sent[0].params['item'], [{ songid: 1 }, { songid: 2 }]);
});

test('playlistClear emite Playlist.Clear', async () => {
  const { kodi, sent } = stubKodi();
  await playlistClear(kodi, AUDIO_PLAYLIST);
  assert.equal(sent[0].method, 'Playlist.Clear');
  assert.equal(sent[0].params['playlistid'], AUDIO_PLAYLIST);
});

test('playlistRemove emite Playlist.Remove con la posición', async () => {
  const { kodi, sent } = stubKodi();
  await playlistRemove(kodi, AUDIO_PLAYLIST, 3);
  assert.equal(sent[0].method, 'Playlist.Remove');
  assert.equal(sent[0].params['position'], 3);
});

test('playSongs: clear -> add -> open de la playlist de audio (lanzar lista pop)', async () => {
  const { kodi, sent } = stubKodi();

  const msg = await playSongs(kodi, [10, 11, 12]);

  assert.deepEqual(
    sent.map(c => c.method),
    ['Playlist.Clear', 'Playlist.Add', 'Player.Open']
  );
  // Clear de la playlist de audio.
  assert.equal(sent[0].params['playlistid'], AUDIO_PLAYLIST);
  // Add con las tres canciones.
  assert.deepEqual(sent[1].params['item'], [
    { songid: 10 },
    { songid: 11 },
    { songid: 12 }
  ]);
  // Open de la playlist de audio.
  assert.deepEqual(sent[2].params['item'], { playlistid: AUDIO_PLAYLIST });
  assert.match(msg, /3 canción/);
});

test('playSongs con clear=false no vacía la cola', async () => {
  const { kodi, sent } = stubKodi();

  await playSongs(kodi, [1], { clear: false });

  assert.deepEqual(
    sent.map(c => c.method),
    ['Playlist.Add', 'Player.Open']
  );
});

test('playSongs sin canciones no manda nada', async () => {
  const { kodi, sent } = stubKodi();
  const msg = await playSongs(kodi, []);
  assert.equal(sent.length, 0);
  assert.match(msg, /ninguna canción/);
});
