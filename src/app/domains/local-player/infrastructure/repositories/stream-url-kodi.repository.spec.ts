import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { of } from 'rxjs';

import { StreamUrlKodiRepository } from './stream-url-kodi.repository';
import { KodiRpcService } from '@shared/services/kodi-rpc.service';
import { KodiConfigService } from '@shared/services/kodi-config.service';
import { Methods } from '@shared/enums/methods';

describe('StreamUrlKodiRepository', () => {
  let repository: StreamUrlKodiRepository;
  let query: jasmine.Spy;

  function setup(result: unknown): void {
    query = jasmine.createSpy('query').and.returnValue(of(result));

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: KodiRpcService, useValue: { query } },
        { provide: KodiConfigService, useValue: { httpBaseUrl: 'http://kodi:8080' } }
      ]
    });

    repository = TestBed.inject(StreamUrlKodiRepository);
  }

  afterEach(() => TestBed.resetTestingModule());

  it('pide Files.PrepareDownload con la ruta y compone la URL contra el webserver de Kodi', () => {
    setup({ details: { path: 'vfs/music/song.flac' } });

    let url = '';
    repository.resolve('/music/song.flac').subscribe(u => (url = u));

    expect(query).toHaveBeenCalledWith(Methods.FilesPrepareDownload, {
      path: '/music/song.flac'
    });

    expect(url).toBe('http://kodi:8080/vfs/music/song.flac');
  });

  it('respeta una ruta ya absoluta devuelta por Kodi', () => {
    setup({ details: { path: 'http://other/stream.mp3' } });

    let url = '';
    repository.resolve('/x.mp3').subscribe(u => (url = u));

    expect(url).toBe('http://other/stream.mp3');
  });

  it('lanza si Kodi no devuelve ruta', () => {
    setup({ details: {} });

    let errored = false;
    repository.resolve('/x.mp3').subscribe({ error: () => (errored = true) });

    expect(errored).toBeTrue();
  });
});
