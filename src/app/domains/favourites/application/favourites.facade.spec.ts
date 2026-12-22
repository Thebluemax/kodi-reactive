import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { Subject, of, throwError } from 'rxjs';

import { FavouritesFacade } from './favourites.facade';
import { FavouriteRepository } from '../domain/repositories/favourite.repository';
import { Favourite } from '../domain/entities/favourite.entity';

const FAV: Favourite = { title: 'A', path: '/a.mkv', thumbnail: '' };

describe('FavouritesFacade', () => {
  let facade: FavouritesFacade;
  let repository: jasmine.SpyObj<FavouriteRepository>;

  beforeEach(() => {
    repository = jasmine.createSpyObj('FavouriteRepository', ['getFavourites', 'toggle', 'play']);
    repository.toggle.and.returnValue(of(undefined));
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: FavouriteRepository, useValue: repository }
      ]
    });
    facade = TestBed.inject(FavouritesFacade);
  });

  it('carga una sola vez aunque se pida desde varias filas', () => {
    const response = new Subject<Favourite[]>();
    repository.getFavourites.and.returnValue(response);

    facade.ensureLoaded();
    facade.ensureLoaded();
    response.next([FAV]);
    response.complete();
    facade.ensureLoaded();

    expect(repository.getFavourites).toHaveBeenCalledTimes(1);
    expect(facade.isFavourite('/a.mkv')).toBeTrue();
    expect(facade.isLoading()).toBeFalse();
  });

  it('expone el error de carga', () => {
    repository.getFavourites.and.returnValue(throwError(() => new Error('sin conexión')));

    facade.reload();

    expect(facade.loadError()).toBe('sin conexión');
    expect(facade.isLoading()).toBeFalse();
  });

  it('no envía una segunda orden mientras la primera está en curso', () => {
    const response = new Subject<Favourite[]>();
    repository.getFavourites.and.returnValue(response);

    facade.setFavourite(FAV, true).subscribe();
    facade.setFavourite(FAV, true).subscribe();

    expect(facade.isPending('/a.mkv')).toBeTrue();
    expect(repository.getFavourites).toHaveBeenCalledTimes(1);
  });

  it('ante un fallo relee el estado real y propaga el error', () => {
    repository.getFavourites.and.returnValues(of([]), of([]), of([FAV]));
    let failed = false;

    facade.setFavourite(FAV, true).subscribe({ error: () => (failed = true) });

    expect(failed).toBeTrue();
    expect(facade.isFavourite('/a.mkv')).toBeTrue();
    expect(facade.isPending('/a.mkv')).toBeFalse();
  });
});
