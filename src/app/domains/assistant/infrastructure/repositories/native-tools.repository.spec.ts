import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';

import { ListenBrainzConfigService } from '@domains/listenbrainz';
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
  kodi_playlist_remove: 'position* playlistid',
  kodi_list_favourites: '',
  kodi_favourite_current: '',
  kodi_unfavourite_current: '',
  listenbrainz_top_artists: 'user range year count',
  listenbrainz_top_releases: 'user range year count',
  listenbrainz_top_recordings: 'user range year count',
  listenbrainz_listening_activity: 'user range year',
  listenbrainz_listens: 'user count max_ts',
  listenbrainz_user_playlists: 'user count offset',
  listenbrainz_playlists_created_for: 'user count offset',
  listenbrainz_get_playlist: 'playlist_mbid* fetch_metadata',
  listenbrainz_list_loves: 'user score count offset',
  listenbrainz_feedback_for_recordings: 'user recording_mbids*',
  listenbrainz_create_playlist: 'title* recording_mbids public',
  listenbrainz_playlist_add_items: 'playlist_mbid* recording_mbids* offset',
  listenbrainz_playlist_remove_items: 'playlist_mbid* index* count',
  listenbrainz_delete_playlist: 'playlist_mbid*',
  listenbrainz_set_feedback: 'recording_mbid* feedback*'
};

describe('NativeToolsRepository', () => {
  let rpc: jasmine.SpyObj<KodiRpcService>;
  let repository: NativeToolsRepository;

  beforeEach(() => {
    localStorage.clear();
    rpc = jasmine.createSpyObj<KodiRpcService>('KodiRpcService', ['query', 'command']);
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        NativeToolsRepository,
        { provide: KodiRpcService, useValue: rpc }
      ]
    });
    repository = TestBed.inject(NativeToolsRepository);
  });

  afterEach(() => localStorage.clear());

  it('ofrece las tools de reproducción, biblioteca, cola, favoritos y ListenBrainz', async () => {
    const names = (await repository.listTools()).map(tool => tool.name);

    expect(names.sort()).toEqual(
      [
        ...EXPECTED_GROUPS.playback,
        ...EXPECTED_GROUPS.library,
        ...EXPECTED_GROUPS.queue,
        ...EXPECTED_GROUPS['kodi-favourites'],
        ...EXPECTED_GROUPS['listenbrainz-read'],
        ...EXPECTED_GROUPS['listenbrainz-write']
      ].sort()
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

  describe('ListenBrainz', () => {
    const API = 'https://api.listenbrainz.org/1';
    const MBID = '40313583-d07e-4ed3-a2db-1a6d3f63906e';
    const config = () => TestBed.inject(ListenBrainzConfigService);
    const http = () => TestBed.inject(HttpTestingController);

    it('lee con el usuario de Ajustes y entrega la respuesta compacta', async () => {
      config().setUsername('maxi');

      const call = repository.callTool('listenbrainz_top_artists', { range: 'week' });
      const request = http().expectOne(`${API}/stats/user/maxi/artists?range=week`);
      request.flush({ payload: { artists: [{ artist_name: 'Gorillaz', listen_count: 3 }] } });

      expect(request.request.headers.has('Authorization')).toBeFalse();
      expect((await call).content).toBe('{"items":[{"artist":"Gorillaz","listens":3}]}');
    });

    it('un año sin estadísticas es un error y no llama', async () => {
      config().setUsername('maxi');

      const result = await repository.callTool('listenbrainz_top_recordings', { year: 2019 });

      expect(result.isError).toBeTrue();
      expect(result.content).toContain('2019');
      http().expectNone(() => true);
    });

    it('un 204 dice que aún no está calculado', async () => {
      const call = repository.callTool('listenbrainz_top_artists', { range: 'year', user: 'rob' });
      http()
        .expectOne(`${API}/stats/user/rob/artists?range=year`)
        .flush(null, { status: 204, statusText: 'No Content' });

      expect((await call).content).toContain('todavía no ha calculado');
    });

    it('sin usuario es un error y no llama', async () => {
      const result = await repository.callTool('listenbrainz_listens', {});

      expect(result.isError).toBeTrue();
      http().expectNone(() => true);
    });

    it('escribir sin token es un error y no llama', async () => {
      const result = await repository.callTool('listenbrainz_delete_playlist', {
        playlist_mbid: MBID
      });

      expect(result.isError).toBeTrue();
      expect(result.content).toContain('token');
      http().expectNone(() => true);
    });

    it('escribe con el token en la cabecera', async () => {
      config().setToken('secreto');

      const call = repository.callTool('listenbrainz_set_feedback', {
        recording_mbid: MBID,
        feedback: 'love'
      });
      const request = http().expectOne(`${API}/feedback/recording-feedback`);
      request.flush({ status: 'ok' });

      expect(request.request.headers.get('Authorization')).toBe('Token secreto');
      expect(request.request.body).toEqual({ recording_mbid: MBID, score: 1 });
      expect((await call).isError).toBeFalse();
    });

    it('un MBID que no lo es no llega a la ruta', async () => {
      config().setToken('secreto');

      const result = await repository.callTool('listenbrainz_delete_playlist', {
        playlist_mbid: '../otra'
      });

      expect(result.isError).toBeTrue();
      http().expectNone(() => true);
    });

    it('un token rechazado se dice', async () => {
      config().setToken('malo');

      const call = repository.callTool('listenbrainz_create_playlist', { title: 'x' });
      http()
        .expectOne(`${API}/playlist/create`)
        .flush({ error: 'Invalid token' }, { status: 401, statusText: 'Unauthorized' });

      expect((await call).content).toContain('Revisa el token');
    });
  });
});
