// ==========================================================================
// INFRASTRUCTURE - Favourite Kodi Repository Implementation
// ==========================================================================

import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import { FavouriteRepository } from '../../domain/repositories/favourite.repository';
import {
  Favourite,
  FavouriteFactory,
  KodiFavouriteResponse
} from '../../domain/entities/favourite.entity';
import { KodiRpcService } from '@shared/services/kodi-rpc.service';
import { Methods } from '@shared/enums/methods';

interface KodiFavouritesResult {
  /** Sin ningún favorito Kodi devuelve `null`, no una lista vacía. */
  favourites?: KodiFavouriteResponse[] | null;
}

@Injectable({
  providedIn: 'root'
})
export class FavouriteKodiRepository extends FavouriteRepository {
  private readonly rpc = inject(KodiRpcService);

  getFavourites(): Observable<Favourite[]> {
    return this.rpc
      .query<KodiFavouritesResult>(Methods.FavouritesGetFavourites, {
        properties: ['path', 'thumbnail']
      })
      .pipe(map(result => FavouriteFactory.fromKodiResponseList(result.favourites ?? [])));
  }

  toggle(favourite: Favourite): Observable<void> {
    return this.rpc.command(Methods.FavouritesAddFavourite, {
      title: favourite.title,
      type: 'media',
      path: favourite.path,
      ...(favourite.thumbnail ? { thumbnail: favourite.thumbnail } : {})
    });
  }

  play(path: string): Observable<void> {
    return this.rpc.command(Methods.PlayerOpen, { item: { file: path } });
  }
}
