// ==========================================================================
// APPLICATION - Enqueue Album Use Case
// ==========================================================================
// Añade todas las pistas de un álbum al reproductor local, reutilizando el
// repositorio de álbumes de `music/` para obtenerlas (solo lectura).
// ==========================================================================

import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map, tap } from 'rxjs/operators';

import { AlbumRepository } from '@domains/music/album';
import { QueueItem, QueueItemFactory } from '../../domain/entities/queue-item.entity';
import { LocalPlayerFacade } from '../local-player.facade';

@Injectable({ providedIn: 'root' })
export class EnqueueAlbumUseCase {
  private readonly albums = inject(AlbumRepository);
  private readonly player = inject(LocalPlayerFacade);

  /** Resuelve las pistas del álbum, las encola y las devuelve. */
  execute(albumId: number): Observable<QueueItem[]> {
    return this.albums.getAlbumTracks(albumId).pipe(
      map(tracks => QueueItemFactory.fromTracks(tracks)),
      tap(items => this.player.enqueue(items))
    );
  }
}
