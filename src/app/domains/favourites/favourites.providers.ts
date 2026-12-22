import { Provider } from '@angular/core';
import { FavouriteRepository } from './domain/repositories/favourite.repository';
import { FavouriteKodiRepository } from './infrastructure/repositories/favourite-kodi.repository';

export const FAVOURITES_PROVIDERS: Provider[] = [
  {
    provide: FavouriteRepository,
    useClass: FavouriteKodiRepository
  }
];
