import { Observable } from 'rxjs';
import { Favourite } from '../entities/favourite.entity';

export abstract class FavouriteRepository {
  abstract getFavourites(): Observable<Favourite[]>;

  /**
   * Interruptor de Kodi: añade el favorito, o lo quita si ya existe.
   * No llamar sin haber comprobado antes el estado.
   */
  abstract toggle(favourite: Favourite): Observable<void>;

  abstract play(path: string): Observable<void>;
}
