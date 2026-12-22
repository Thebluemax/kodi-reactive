// ==========================================================================
// APPLICATION USE CASE - Set Favourite
// ==========================================================================
// Kodi solo ofrece un interruptor, así que aquí se traduce a una intención:
// releer, no tocar si ya está como se pide, alternar y verificar.
// ==========================================================================

import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';
import { FavouriteRepository } from '../../domain/repositories/favourite.repository';
import { Favourite } from '../../domain/entities/favourite.entity';

@Injectable({
  providedIn: 'root'
})
export class SetFavouriteUseCase {
  private readonly repository = inject(FavouriteRepository);

  /** Devuelve la lista de favoritos tal como ha quedado en Kodi. */
  execute(favourite: Favourite, desired: boolean): Observable<Favourite[]> {
    return this.repository.getFavourites().pipe(
      switchMap(before => {
        const stored = before.find(item => item.path === favourite.path);
        if (!!stored === desired) {
          return of(before);
        }

        // Al quitar se reenvían los datos guardados, que son los que Kodi reconoce.
        return this.repository.toggle(stored ?? favourite).pipe(
          switchMap(() => this.repository.getFavourites()),
          map(after => {
            if (after.some(item => item.path === favourite.path) !== desired) {
              throw new Error('Kodi aceptó la orden pero el favorito no ha cambiado');
            }
            return after;
          })
        );
      })
    );
  }
}
