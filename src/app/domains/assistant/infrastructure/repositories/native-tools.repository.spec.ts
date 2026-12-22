import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';

import { KodiRpcService } from '@shared/services/kodi-rpc.service';
import { EXPECTED_GROUPS } from '../../domain/testing/known-tools.fixture';
import { NativeToolsRepository } from './native-tools.repository';

/** Parámetros de cada tool tal como los publica el MCP; `*` = obligatorio. */
const PARAMETERS: Readonly<Record<string, string>> = {
  kodi_ping: '',
  kodi_playback_status: '',
  kodi_play_pause: '',
  kodi_stop: '',
  kodi_next: '',
  kodi_previous: '',
  kodi_set_volume: 'volume*',
  kodi_set_mute: 'mute*',
  kodi_list_songs: 'search genre artist album artistid albumid genreid sort limit offset',
  kodi_list_albums: 'search genre artist artistid genreid sort limit offset',
  kodi_list_artists: 'search genre genreid albumid sort limit offset',
  kodi_list_audio_genres: '',
  kodi_list_movies: 'search genre sort limit offset',
  kodi_list_tvshows: 'search genre sort limit offset',
  kodi_list_seasons: 'tvshowid* sort limit offset',
  kodi_list_episodes: 'tvshowid season search sort limit offset',
  kodi_list_video_genres: 'type*',
  kodi_play: 'songid albumid artistid movieid episodeid playlistid file',
  kodi_play_songs: 'songids* clear',
  kodi_playlist_add: 'playlistid songids albumids',
  kodi_playlist_clear: 'playlistid',
  kodi_playlist_remove: 'position* playlistid'
};

describe('NativeToolsRepository', () => {
  let rpc: jasmine.SpyObj<KodiRpcService>;
  let repository: NativeToolsRepository;

  beforeEach(() => {
    rpc = jasmine.createSpyObj<KodiRpcService>('KodiRpcService', ['query', 'command']);
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        NativeToolsRepository,
        { provide: KodiRpcService, useValue: rpc }
      ]
    });
    repository = TestBed.inject(NativeToolsRepository);
  });

  it('ofrece exactamente las tools de reproducción, biblioteca y cola', async () => {
    const names = (await repository.listTools()).map(tool => tool.name);

    expect(names.sort()).toEqual(
      [...EXPECTED_GROUPS.playback, ...EXPECTED_GROUPS.library, ...EXPECTED_GROUPS.queue].sort()
    );
  });

  it('publica los mismos parámetros que el MCP', async () => {
    for (const tool of await repository.listTools()) {
      const schema = tool.inputSchema as { properties: object; required?: string[] };
      const parameters = Object.keys(schema.properties)
        .map(name => (schema.required?.includes(name) ? `${name}*` : name))
        .join(' ');

      expect(parameters).withContext(tool.name).toBe(PARAMETERS[tool.name]);
    }
  });

  it('entrega el texto tal cual y lo demás como JSON', async () => {
    rpc.query.and.returnValue(of({ genres: [] }) as Observable<never>);

    expect(await repository.callTool('kodi_ping', {})).toEqual({
      content: 'kodi-reactive OK',
      isError: false
    });

    expect((await repository.callTool('kodi_list_audio_genres', {})).content).toBe(
      '{"items":[],"total":0}'
    );
  });

  it('un argumento inválido es un error y no llega a Kodi', async () => {
    const result = await repository.callTool('kodi_set_volume', { volume: 150 });

    expect(result.isError).toBeTrue();
    expect(result.content).toContain('"volume"');
    expect(rpc.query).not.toHaveBeenCalled();
  });

  it('un rechazo de Kodi es un error para el modelo', async () => {
    rpc.command.and.returnValue(throwError(() => new Error('Invalid params')));

    expect(await repository.callTool('kodi_playlist_clear', {})).toEqual({
      content: 'Invalid params',
      isError: true
    });
  });

  it('una tool desconocida es un error', async () => {
    expect((await repository.callTool('kodi_remote_up', {})).isError).toBeTrue();
  });

  it('cancelar aborta la petición en curso y no envía las siguientes', async () => {
    let unsubscribed = false;
    rpc.command.and.returnValue(
      new Observable<void>(() => () => {
        unsubscribed = true;
      })
    );
    const controller = new AbortController();

    const call = repository.callTool('kodi_play_songs', { songids: [1] }, controller.signal);
    controller.abort();

    await expectAsync(call).toBeRejectedWith(jasmine.objectContaining({ name: 'AbortError' }));

    expect(unsubscribed).toBeTrue();
    expect(rpc.command).toHaveBeenCalledTimes(1);
  });
});
