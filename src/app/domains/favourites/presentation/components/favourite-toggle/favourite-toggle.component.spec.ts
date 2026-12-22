import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { of } from 'rxjs';

import { FavouriteToggleComponent } from './favourite-toggle.component';
import { FavouritesFacade } from '../../../application/favourites.facade';
import { NotificationService } from '@shared/services/notification.service';

describe('FavouriteToggleComponent', () => {
  const favourite = signal(false);
  let facade: jasmine.SpyObj<FavouritesFacade>;
  let fixture: ComponentFixture<FavouriteToggleComponent>;

  function iconName(element: HTMLElement): string | undefined {
    return (element.querySelector('ion-icon') as unknown as { name?: string }).name;
  }

  async function render(path: string): Promise<HTMLElement> {
    fixture = TestBed.createComponent(FavouriteToggleComponent);
    fixture.componentRef.setInput('title', 'A');
    fixture.componentRef.setInput('path', path);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    favourite.set(false);
    facade = jasmine.createSpyObj('FavouritesFacade', [
      'ensureLoaded', 'isFavourite', 'isPending', 'isLoading', 'setFavourite'
    ]);
    facade.isFavourite.and.callFake(() => favourite());
    facade.isPending.and.returnValue(false);
    facade.isLoading.and.returnValue(false);
    facade.setFavourite.and.returnValue(of(undefined));
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: FavouritesFacade, useValue: facade },
        { provide: NotificationService, useValue: {} }
      ]
    });
  });

  it('sin marcar ofrece añadir y pide marcar', async () => {
    const element = await render('/a.mkv');
    const button = element.querySelector('ion-button')!;

    expect(iconName(element)).toBe('heart-outline');
    button.click();

    expect(facade.setFavourite).toHaveBeenCalledOnceWith(
      { title: 'A', path: '/a.mkv', thumbnail: '' }, true
    );
  });

  it('marcado ofrece quitar', async () => {
    favourite.set(true);
    const element = await render('/a.mkv');
    const button = element.querySelector('ion-button')!;

    expect(iconName(element)).toBe('heart');
    button.click();

    expect(facade.setFavourite.calls.mostRecent().args[1]).toBeFalse();
  });

  it('sin ruta no muestra el botón', async () => {
    const element = await render('');

    expect(element.querySelector('ion-button')).toBeNull();
  });
});
