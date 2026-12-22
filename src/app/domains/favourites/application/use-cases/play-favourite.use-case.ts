import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { FavouriteRepository } from '../../domain/repositories/favourite.repository';

@Injectable({
  providedIn: 'root'
})
export class PlayFavouriteUseCase {
  private readonly repository = inject(FavouriteRepository);

  execute(path: string): Observable<void> {
    return this.repository.play(path);
  }
}
