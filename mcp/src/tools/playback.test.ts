import { test } from 'node:test';
import assert from 'node:assert/strict';

import { KodiClient, type FetchFn } from '../kodi-client.js';
import {
  playbackStatus,
  playPause,
  stop,
  goTo,
  setVolume,
  setMute
} from './playback.js';

interface SentCall {
  method: string;
  params: unknown;
}

/**
 * KodiClient con un fetch falso que enruta por método: responde con el
 * resultado mapeado y registra cada método/params enviados.
 */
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

test('playbackStatus: nada reproduciéndose devuelve playing=false y volumen', async () => {
  const { kodi } = stubKodi({
    'Application.GetProperties': { volume: 42, muted: false },
    'Player.GetActivePlayers': []
  });

  const status = (await playbackStatus(kodi)) as {
    playing: boolean;
    volume: number;
    muted: boolean;
  };

  assert.equal(status.playing, false);
  assert.equal(status.volume, 42);
  assert.equal(status.muted, false);
});

test('playbackStatus: con reproductor activo devuelve item y progreso', async () => {
  const { kodi } = stubKodi({
    'Application.GetProperties': { volume: 50, muted: false },
    'Player.GetActivePlayers': PLAYER,
    'Player.GetProperties': { speed: 1, percentage: 25 },
    'Player.GetItem': { item: { title: 'Canción', album: 'Disco' } }
  });

  const status = (await playbackStatus(kodi)) as {
    playing: boolean;
    item: { title: string } | null;
  };

  assert.equal(status.playing, true);
  assert.equal(status.item?.title, 'Canción');
});

test('playbackStatus: pista cargada en pausa da playing=false y paused=true', async () => {
  const { kodi } = stubKodi({
    'Application.GetProperties': { volume: 50, muted: false },
    'Player.GetActivePlayers': PLAYER,
    'Player.GetProperties': { speed: 0, percentage: 10 },
    'Player.GetItem': { item: { title: 'En pausa' } }
  });

  const status = (await playbackStatus(kodi)) as {
    playing: boolean;
    paused: boolean;
  };

  assert.equal(status.playing, false);
  assert.equal(status.paused, true);
});

test('playPause: usa el playerid del reproductor activo', async () => {
  const { kodi, sent } = stubKodi({
    'Player.GetActivePlayers': PLAYER,
    'Player.PlayPause': { speed: 0 }
  });

  const msg = await playPause(kodi);

  const call = sent.find(c => c.method === 'Player.PlayPause');
  assert.deepEqual(call?.params, [0]);
  assert.match(msg, /pausa/i);
});

test('playPause: sin reproductor activo avisa y no manda PlayPause', async () => {
  const { kodi, sent } = stubKodi({ 'Player.GetActivePlayers': [] });

  const msg = await playPause(kodi);

  assert.match(msg, /nada reproduciéndose/i);
  assert.equal(
    sent.find(c => c.method === 'Player.PlayPause'),
    undefined
  );
});

test('stop: manda Player.Stop con el playerid activo', async () => {
  const { kodi, sent } = stubKodi({
    'Player.GetActivePlayers': PLAYER,
    'Player.Stop': 'OK'
  });

  await stop(kodi);

  assert.deepEqual(
    sent.find(c => c.method === 'Player.Stop')?.params,
    [0]
  );
});

test('goTo: next y previous mandan Player.GoTo con la dirección', async () => {
  const { kodi, sent } = stubKodi({
    'Player.GetActivePlayers': PLAYER,
    'Player.GoTo': 'OK'
  });

  await goTo(kodi, 'next');
  await goTo(kodi, 'previous');

  const calls = sent.filter(c => c.method === 'Player.GoTo');
  assert.deepEqual(calls[0].params, [0, 'next']);
  assert.deepEqual(calls[1].params, [0, 'previous']);
});

test('setVolume: manda Application.SetVolume con el valor', async () => {
  const { kodi, sent } = stubKodi({ 'Application.SetVolume': 30 });

  const msg = await setVolume(kodi, 30);

  assert.deepEqual(
    sent.find(c => c.method === 'Application.SetVolume')?.params,
    [30]
  );
  assert.match(msg, /30/);
});

test('setMute: manda Application.SetMute con el booleano', async () => {
  const { kodi, sent } = stubKodi({ 'Application.SetMute': true });

  const msg = await setMute(kodi, true);

  assert.deepEqual(
    sent.find(c => c.method === 'Application.SetMute')?.params,
    [true]
  );
  assert.match(msg, /silenciado/i);
});
