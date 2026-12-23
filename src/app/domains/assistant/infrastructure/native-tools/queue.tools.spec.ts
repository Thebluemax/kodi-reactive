import { QUEUE_TOOLS } from './queue.tools';
import { FakeKodi, runTool } from './testing-kodi';

describe('tools nativas de cola', () => {
  const run = (name: string, kodi: FakeKodi, args?: Record<string, unknown>) =>
    runTool(QUEUE_TOOLS, name, kodi, args);

  it('kodi_play abre el item pedido', async () => {
    const kodi = new FakeKodi();

    await run('kodi_play', kodi, { movieid: 4 });

    expect(kodi.calls).toEqual([['Player.Open', { item: { movieid: 4 } }]]);
  });

  for (const args of [{}, { songid: 1, albumid: 2 }]) {
    it(`kodi_play con ${Object.keys(args).length} claves es un error`, async () => {
      const kodi = new FakeKodi();

      await expectAsync(run('kodi_play', kodi, args)).toBeRejectedWithError(/exactamente un item/);

      expect(kodi.calls).toEqual([]);
    });
  }

  it('play_songs vacía, añade y abre la cola', async () => {
    const kodi = new FakeKodi();

    await run('kodi_play_songs', kodi, { songids: [1, 2] });

    expect(kodi.calls).toEqual([
      ['Playlist.Clear', { playlistid: 0 }],
      ['Playlist.Add', { playlistid: 0, item: [{ songid: 1 }, { songid: 2 }] }],
      ['Player.Open', { item: { playlistid: 0 } }]
    ]);
  });

  it('play_songs con clear=false no vacía', async () => {
    const kodi = new FakeKodi();

    await run('kodi_play_songs', kodi, { songids: [1], clear: false });

    expect(kodi.calls[0][0]).toBe('Playlist.Add');
  });

  it('añadir, vaciar y quitar usan la playlist de audio por defecto', async () => {
    const kodi = new FakeKodi();

    await run('kodi_playlist_add', kodi, { albumids: [3] });
    await run('kodi_playlist_clear', kodi);
    await run('kodi_playlist_remove', kodi, { position: 0, playlistid: 1 });

    expect(kodi.calls).toEqual([
      ['Playlist.Add', { playlistid: 0, item: [{ albumid: 3 }] }],
      ['Playlist.Clear', { playlistid: 0 }],
      ['Playlist.Remove', { playlistid: 1, position: 0 }]
    ]);
  });

  it('añadir sin items es un error', async () => {
    await expectAsync(run('kodi_playlist_add', new FakeKodi())).toBeRejectedWithError(/al menos/);
  });
});
