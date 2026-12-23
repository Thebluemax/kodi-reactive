import { FAVOURITES_TOOLS } from './favourites.tools';
import { KodiPort } from './native-tool';

/** Kodi mínimo en el que AddFavourite alterna, como el real. */
function fakeKodi(initial: string[] = []) {
  const paths = new Set(initial);
  const kodi: KodiPort = {
    query: async <T>(method: string) => {
      const answers: Record<string, unknown> = {
        'Player.GetActivePlayers': [{ playerid: 0 }],
        'Player.GetItem': { item: { title: 'Canción', file: '/m/a.mp3' } },
        'Favourites.GetFavourites': {
          favourites: [...paths].map(path => ({ title: 'Canción', type: 'media', path }))
        }
      };
      return answers[method] as T;
    },
    command: async (_method, params) => {
      const { path } = params as { path: string };
      if (!paths.delete(path)) {
        paths.add(path);
      }
    }
  };
  return { kodi, paths };
}

const run = (name: string, kodi: KodiPort) =>
  FAVOURITES_TOOLS.find(tool => tool.name === name)!.run(kodi, {});

describe('tools nativas de favoritos', () => {
  it('marca lo que suena, y repetirlo no lo quita', async () => {
    const { kodi, paths } = fakeKodi();

    await run('kodi_favourite_current', kodi);
    const again = await run('kodi_favourite_current', kodi);

    expect(again).toContain('Ya era favorito');
    expect([...paths]).toEqual(['/m/a.mp3']);
  });

  it('quita el favorito, y sin serlo no lo añade', async () => {
    const { kodi, paths } = fakeKodi(['/m/a.mp3']);

    await run('kodi_unfavourite_current', kodi);
    const again = await run('kodi_unfavourite_current', kodi);

    expect(again).toContain('No estaba en favoritos');
    expect(paths.size).toBe(0);
  });
});
