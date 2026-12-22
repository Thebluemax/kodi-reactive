import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { FavouriteRepository } from '../../domain/repositories/favourite.repository';
import { Favourite } from '../../domain/entities/favourite.entity';

@Injectable({
  providedIn: 'root'
})
export class GetFavouritesUseCase {
  private readonly repository = inject(FavouriteRepository);

  execute(): Observable<Favourite[]> {
    return this.repository.getFavourites();
  }
}
