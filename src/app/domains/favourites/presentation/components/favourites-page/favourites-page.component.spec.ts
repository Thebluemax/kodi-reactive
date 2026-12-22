import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { of, throwError } from 'rxjs';

import { FavouritesPageComponent } from './favourites-page.component';
import { FavouriteRepository } from '../../../domain/repositories/favourite.repository';
import { NotificationService } from '@shared/services/notification.service';
import { KodiConfigService } from '@shared/services/kodi-config.service';

describe('FavouritesPageComponent', () => {
  let repository: jasmine.SpyObj<FavouriteRepository>;

  async function render(): Promise<HTMLElement> {
    const fixture = TestBed.createComponent(FavouritesPageComponent);
    fixture.componentInstance.ionViewWillEnter();
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    repository = jasmine.createSpyObj('FavouriteRepository', ['getFavourites', 'toggle', 'play']);
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: FavouriteRepository, useValue: repository },
        { provide: NotificationService, useValue: {} },
        { provide: KodiConfigService, useValue: { httpBaseUrl: '' } }
      ]
    });
  });

  it('lista los favoritos y reproduce por ruta', async () => {
    repository.getFavourites.and.returnValue(of([{ title: 'Peli', path: '/a.mkv', thumbnail: '' }]));
    repository.play.and.returnValue(of(undefined));

    const element = await render();
    element.querySelector<HTMLElement>('ion-button[title="Reproducir"]')!.click();

    expect(element.textContent).toContain('Peli');
    expect(repository.play).toHaveBeenCalledOnceWith('/a.mkv');
  });

  it('muestra el estado vacío', async () => {
    repository.getFavourites.and.returnValue(of([]));

    expect((await render()).textContent).toContain('No hay favoritos');
  });

  it('distingue el error del vacío', async () => {
    repository.getFavourites.and.returnValue(throwError(() => new Error('sin conexión')));

    const element = await render();

    expect(element.textContent).toContain('sin conexión');
    expect(element.textContent).not.toContain('No hay favoritos');
  });
});
