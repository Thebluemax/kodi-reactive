import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { of } from 'rxjs';

import { SetFavouriteUseCase } from './set-favourite.use-case';
import { FavouriteRepository } from '../../domain/repositories/favourite.repository';
import { Favourite } from '../../domain/entities/favourite.entity';

const DRAFT: Favourite = { title: 'Nuevo', path: '/a.mkv', thumbnail: '' };
const STORED: Favourite = { title: 'Guardado', path: '/a.mkv', thumbnail: 'image://x' };

describe('SetFavouriteUseCase', () => {
  let useCase: SetFavouriteUseCase;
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
    useCase = TestBed.inject(SetFavouriteUseCase);
  });

  it('no envía nada si Kodi ya está como se pide', () => {
    repository.getFavourites.and.returnValue(of([STORED]));

    useCase.execute(DRAFT, true).subscribe();

    expect(repository.toggle).not.toHaveBeenCalled();
  });

  it('marca y devuelve la lista resultante', () => {
    repository.getFavourites.and.returnValues(of([]), of([DRAFT]));
    let items: Favourite[] | undefined;

    useCase.execute(DRAFT, true).subscribe(result => (items = result));

    expect(repository.toggle).toHaveBeenCalledOnceWith(DRAFT);
    expect(items).toEqual([DRAFT]);
  });

  it('al quitar reenvía los datos guardados', () => {
    repository.getFavourites.and.returnValues(of([STORED]), of([]));

    useCase.execute(DRAFT, false).subscribe();

    expect(repository.toggle).toHaveBeenCalledOnceWith(STORED);
  });

  it('falla si la verificación no coincide', () => {
    repository.getFavourites.and.returnValue(of([]));
    let failed = false;

    useCase.execute(DRAFT, true).subscribe({ error: () => (failed = true) });

    expect(failed).toBeTrue();
  });
});
