import { LIBRARY_READ_TOOLS } from './library-read.tools';
import { FakeKodi, runTool } from './testing-kodi';

describe('tools nativas de biblioteca', () => {
  const run = (name: string, kodi: FakeKodi, args?: Record<string, unknown>) =>
    runTool(LIBRARY_READ_TOOLS, name, kodi, args);
  const params = (kodi: FakeKodi) => kodi.calls[0][1] as Record<string, unknown>;

  it('canciones: filtro por texto, orden y paginación por defecto', async () => {
    const kodi = new FakeKodi({ 'AudioLibrary.GetSongs': {} });

    await run('kodi_list_songs', kodi, { genre: 'Pop', search: 'amor' });

    expect(params(kodi)).toEqual({
      properties: ['title'],
      limits: { start: 0, end: 50 },
      sort: { method: 'track', order: 'ascending' },
      filter: {
        and: [
          { field: 'genre', operator: 'is', value: 'Pop' },
          { field: 'title', operator: 'contains', value: 'amor' }
        ]
      }
    });
  });

  it('un id mezclado con texto es un error, sin llamar a Kodi', async () => {
    const kodi = new FakeKodi();

    await expectAsync(
      run('kodi_list_songs', kodi, { genreid: 1, search: 'amor' })
    ).toBeRejectedWithError(/no se puede combinar con search/);

    expect(kodi.calls).toEqual([]);
  });

  it('el filtro por id respeta offset y limit', async () => {
    const kodi = new FakeKodi({ 'AudioLibrary.GetSongs': {} });

    await run('kodi_list_songs', kodi, { artistid: 7, offset: 10, limit: 5 });

    expect(params(kodi)['filter']).toEqual({ artistid: 7 });
    expect(params(kodi)['limits']).toEqual({ start: 10, end: 15 });
  });

  it('dos ids a la vez es un error, sin llamar a Kodi', async () => {
    const kodi = new FakeKodi();

    await expectAsync(run('kodi_list_albums', kodi, { artistid: 1, genreid: 2 })).toBeRejectedWithError(
      /solo uno/
    );

    expect(kodi.calls).toEqual([]);
  });

  it('recorta los items y devuelve el total', async () => {
    const kodi = new FakeKodi({
      'AudioLibrary.GetAlbums': {
        albums: [{ albumid: 1, title: 'Artaud', label: 'Artaud', type: 'album' }],
        limits: { total: 9 }
      }
    });

    expect(await run('kodi_list_albums', kodi)).toEqual({
      items: [{ albumid: 1, title: 'Artaud' }],
      total: 9
    });
  });

  it('los géneros van como «id:nombre»', async () => {
    const kodi = new FakeKodi({
      'AudioLibrary.GetGenres': { genres: [{ genreid: 12, label: 'Rock' }], limits: { total: 1 } }
    });

    expect(await run('kodi_list_audio_genres', kodi)).toEqual({ items: ['12:Rock'], total: 1 });
  });

  it('cada listado llama a su método', async () => {
    const cases: [string, string, Record<string, unknown>?][] = [
      ['kodi_list_artists', 'AudioLibrary.GetArtists'],
      ['kodi_list_audio_genres', 'AudioLibrary.GetGenres'],
      ['kodi_list_movies', 'VideoLibrary.GetMovies'],
      ['kodi_list_tvshows', 'VideoLibrary.GetTVShows'],
      ['kodi_list_seasons', 'VideoLibrary.GetSeasons', { tvshowid: 3 }],
      ['kodi_list_episodes', 'VideoLibrary.GetEpisodes', { tvshowid: 3, season: 1 }],
      ['kodi_list_video_genres', 'VideoLibrary.GetGenres', { type: 'movie' }]
    ];
    for (const [name, method, args] of cases) {
      const kodi = new FakeKodi({ [method]: {} });

      await run(name, kodi, args);

      expect(kodi.calls[0][0]).withContext(name).toBe(method);
    }
  });
});
