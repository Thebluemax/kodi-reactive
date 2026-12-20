// ==========================================================================
// APPLICATION - Media Session Service
// ==========================================================================
// Envoltura fina sobre navigator.mediaSession: publica metadatos de la pista
// actual y registra los handlers de los controles del SO. Degrada en silencio
// si la API no existe. Se abstrae para poder stubbearla en los tests.
// ==========================================================================

import { Injectable } from '@angular/core';
import { QueueItem, QueueItemFactory } from '../domain/entities/queue-item.entity';

export interface MediaSessionHandlers {
  play: () => void;
  pause: () => void;
  previous: () => void;
  next: () => void;
}

@Injectable({ providedIn: 'root' })
export class MediaSessionService {
  private get session(): MediaSession | null {
    return typeof navigator !== 'undefined' && 'mediaSession' in navigator
      ? navigator.mediaSession
      : null;
  }

  /** Publica los metadatos de la pista actual. `artworkUrl` opcional. */
  setMetadata(item: QueueItem, artworkUrl?: string): void {
    const session = this.session;
    if (!session || typeof MediaMetadata === 'undefined') {
      return;
    }

    session.metadata = new MediaMetadata({
      title: item.title,
      artist: QueueItemFactory.artistLabel(item),
      album: item.album,
      artwork: artworkUrl ? [{ src: artworkUrl }] : []
    });
  }

  /** Registra los handlers de los controles del sistema. */
  setHandlers(handlers: MediaSessionHandlers): void {
    const session = this.session;
    if (!session) {
      return;
    }

    session.setActionHandler('play', () => handlers.play());
    session.setActionHandler('pause', () => handlers.pause());
    session.setActionHandler('previoustrack', () => handlers.previous());
    session.setActionHandler('nexttrack', () => handlers.next());
  }

  /** Refleja el estado de reproduccion en los controles del sistema. */
  setPlaybackState(state: 'playing' | 'paused' | 'none'): void {
    const session = this.session;
    if (session) {
      session.playbackState = state;
    }
  }

  /** Limpia metadatos (p. ej. al vaciar la cola). */
  clear(): void {
    const session = this.session;
    if (session) {
      session.metadata = null;
      session.playbackState = 'none';
    }
  }
}
