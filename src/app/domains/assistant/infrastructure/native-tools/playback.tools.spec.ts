import { PLAYBACK_TOOLS } from './playback.tools';
import { FakeKodi, runTool } from './testing-kodi';

describe('tools nativas de reproducción', () => {
  const playing = { 'Player.GetActivePlayers': [{ playerid: 0, type: 'audio' }] };
  const run = (name: string, kodi: FakeKodi, args?: Record<string, unknown>) =>
    runTool(PLAYBACK_TOOLS, name, kodi, args);

  for (const name of ['kodi_play_pause', 'kodi_stop', 'kodi_next', 'kodi_previous']) {
    it(`${name} sin nada reproduciéndose lo dice y no envía la orden`, async () => {
      const kodi = new FakeKodi({ 'Player.GetActivePlayers': [] });

      expect(await run(name, kodi)).toBe('No hay nada reproduciéndose en Kodi.');
      expect(kodi.calls).toEqual([['Player.GetActivePlayers']]);
    });
  }

  it('play_pause, stop y next actúan sobre el reproductor activo', async () => {
    const kodi = new FakeKodi({ ...playing, 'Player.PlayPause': { speed: 0 } });

    expect(await run('kodi_play_pause', kodi)).toBe('Reproducción en pausa.');
    await run('kodi_stop', kodi);
    await run('kodi_next', kodi);

    expect(kodi.calls).toContain(['Player.PlayPause', [0]]);
    expect(kodi.calls).toContain(['Player.Stop', [0]]);
    expect(kodi.calls).toContain(['Player.GoTo', [0, 'next']]);
  });

  it('el estado sin reproductor devuelve solo el volumen', async () => {
    const kodi = new FakeKodi({
      'Player.GetActivePlayers': [],
      'Application.GetProperties': { volume: 40, muted: false }
    });

    expect(await run('kodi_playback_status', kodi)).toEqual({
      playing: false,
      paused: false,
      volume: 40,
      muted: false
    });
  });

  it('el estado en pausa incluye el item', async () => {
    const kodi = new FakeKodi({
      ...playing,
      'Application.GetProperties': { volume: 40, muted: false },
      'Player.GetProperties': { speed: 0 },
      'Player.GetItem': { item: { title: 'Seguir viviendo' } }
    });

    expect(await run('kodi_playback_status', kodi)).toEqual(
      jasmine.objectContaining({ paused: true, item: { title: 'Seguir viviendo' } })
    );
  });

  it('el estado da el género y el MBID como recording_mbid', async () => {
    const kodi = new FakeKodi({
      'Application.GetProperties': { volume: 50, muted: false },
      'Player.GetActivePlayers': [{ playerid: 0, type: 'audio' }],
      'Player.GetProperties': { speed: 1 },
      'Player.GetItem': { item: { genre: ['Techno'], musicbrainztrackid: 'mbid-1' } }
    });

    const status = (await run('kodi_playback_status', kodi)) as { item: unknown };

    expect(status.item).toEqual({ genre: ['Techno'], recording_mbid: 'mbid-1' });
  });

  it('volumen y silencio', async () => {
    const kodi = new FakeKodi({ 'Application.SetVolume': 30, 'Application.SetMute': true });

    expect(await run('kodi_set_volume', kodi, { volume: 30 })).toBe('Volumen fijado a 30.');
    expect(await run('kodi_set_mute', kodi, { mute: true })).toBe('Silenciado.');
    expect(kodi.calls).toEqual([
      ['Application.SetVolume', [30]],
      ['Application.SetMute', [true]]
    ]);
  });
});
