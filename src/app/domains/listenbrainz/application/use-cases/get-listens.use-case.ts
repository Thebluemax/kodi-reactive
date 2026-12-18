// ==========================================================================
// APPLICATION USE CASE - Get Listens
// ==========================================================================

import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ListenBrainzRepository } from '../../domain/repositories/listenbrainz.repository';
import { Listen } from '../../domain/entities/listen.entity';

@Injectable({
  providedIn: 'root'
})
export class GetListensUseCase {
  private readonly repository = inject(ListenBrainzRepository);

  /** `before` = epoch en segundos de la escucha mas antigua ya mostrada. */
  execute(user: string, before?: number): Observable<Listen[]> {
    return this.repository.getListens(user, before);
  }
}
