import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { FavouriteKodiRepository } from './favourite-kodi.repository';
import { Favourite } from '../../domain/entities/favourite.entity';
import { KodiConfigService } from '@shared/services/kodi-config.service';
import { Methods } from '@shared/enums/methods';

const URL = 'http://localhost:8008/jsonrpc';

describe('FavouriteKodiRepository', () => {
  let repository: FavouriteKodiRepository;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: KodiConfigService, useValue: { jsonRpcUrl: URL } }
      ]
    });
    repository = TestBed.inject(FavouriteKodiRepository);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function flush(result: unknown): { method: string; params: unknown } {
    const req = http.expectOne(URL);
    req.flush({ result });
    return req.request.body as { method: string; params: unknown };
  }

  it('devuelve lista vacía cuando Kodi contesta favourites: null', () => {
    let items: Favourite[] | undefined;
    repository.getFavourites().subscribe(result => (items = result));

    expect(flush({ favourites: null }).method).toBe(Methods.FavouritesGetFavourites);
    expect(items).toEqual([]);
  });

  it('solo devuelve los de tipo media', () => {
    let items: Favourite[] | undefined;
    repository.getFavourites().subscribe(result => (items = result));

    flush({
      favourites: [
        { title: 'Peli', type: 'media', path: '/peli.mkv' },
        { title: 'Ventana', type: 'window', window: 'videos' }
      ]
    });

    expect(items).toEqual([{ title: 'Peli', path: '/peli.mkv', thumbnail: '' }]);
  });

  it('alterna con los datos del favorito', () => {
    repository.toggle({ title: 'Peli', path: '/peli.mkv', thumbnail: '' }).subscribe();

    const sent = flush('OK');

    expect(sent.method).toBe(Methods.FavouritesAddFavourite);
    expect(sent.params).toEqual({ title: 'Peli', type: 'media', path: '/peli.mkv' });
  });

  it('reproduce por ruta', () => {
    repository.play('/peli.mkv').subscribe();

    const sent = flush('OK');

    expect(sent.method).toBe(Methods.PlayerOpen);
    expect(sent.params).toEqual({ item: { file: '/peli.mkv' } });
  });
});
