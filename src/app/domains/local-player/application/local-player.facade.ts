// ==========================================================================
// APPLICATION - Local Player Facade
// ==========================================================================
// Orquesta la cola, el motor de audio y los controles del sistema. Mantiene el
// estado por signals para una vista OnPush. Imperativo (como el motor), encaja
// con zoneless: las escrituras de signals desde los callbacks del motor
// refrescan la vista.
// ==========================================================================

import { Injectable, computed, inject, signal } from '@angular/core';

import { StreamUrlResolver } from '../domain/repositories/stream-url-resolver.repository';
import {
  QueueItem,
  QueueItemFactory
} from '../domain/entities/queue-item.entity';
import {
  INITIAL_PLAYBACK_STATE,
  PlaybackState,
  TransportStatus
} from '../domain/entities/playback-state.entity';
import { AudioEngine } from './audio-engine';
import { MediaSessionService } from './media-session.service';
import { guessAudioMime } from './codec';

@Injectable({ providedIn: 'root' })
export class LocalPlayerFacade {
  private readonly resolver = inject(StreamUrlResolver);
  private readonly engine = inject(AudioEngine);
  private readonly mediaSession = inject(MediaSessionService);

  private readonly _queue = signal<QueueItem[]>([]);
  private readonly _state = signal<PlaybackState>(INITIAL_PLAYBACK_STATE);

  /** Identifica la carga en curso para descartar resoluciones obsoletas. */
  private loadToken = 0;

  readonly queue = this._queue.asReadonly();
  readonly state = this._state.asReadonly();
  readonly currentItem = computed<QueueItem | null>(
    () => this._queue()[this._state().currentIndex] ?? null
  );

  constructor() {
    this.engine.onTimeUpdate = position => this.patch({ position });
    this.engine.onDuration = duration => this.patch({ duration });
    this.engine.onEnded = () => this.handleEnded();
    this.engine.onPlaying = () => {
      this.patch({ status: TransportStatus.Playing, error: null });
      this.mediaSession.setPlaybackState('playing');
    };
    this.engine.onPaused = () => {
      if (this._state().status === TransportStatus.Playing) {
        this.patch({ status: TransportStatus.Paused });
        this.mediaSession.setPlaybackState('paused');
      }
    };
    this.engine.onError = message =>
      this.markUnplayable(this._state().currentIndex, message);

    this.mediaSession.setHandlers({
      play: () => this.resume(),
      pause: () => this.pause(),
      previous: () => this.previous(),
      next: () => this.next()
    });
  }

  // ── Cola ────────────────────────────────────────────────────────────────

  /** Añade pistas al final de la cola; arranca si no había nada cargado. */
  enqueue(items: QueueItem[]): void {
    if (!items.length) {
      return;
    }

    const startIndex = this._queue().length;
    this._queue.update(queue => [...queue, ...items]);

    if (this._state().currentIndex === -1) {
      this.playAt(startIndex);
    }
  }

  /** Vacía la cola y detiene la reproducción. */
  clear(): void {
    this.loadToken++;
    this.engine.stop();
    this._queue.set([]);
    this._state.set(INITIAL_PLAYBACK_STATE);
    this.mediaSession.clear();
  }

  /**
   * Baraja la cola (Fisher-Yates) conservando la pista que suena y su índice.
   * No interrumpe la reproducción en curso.
   */
  shuffle(): void {
    const queue = this._queue();
    if (queue.length < 2) {
      return;
    }

    const current = this.currentItem();
    const shuffled = [...queue];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    this._queue.set(shuffled);
    if (current) {
      this.patch({ currentIndex: shuffled.indexOf(current) });
    }
  }

  /** Quita una pista de la cola por índice. */
  removeAt(index: number): void {
    const queue = this._queue();
    if (index < 0 || index >= queue.length) {
      return;
    }

    const current = this._state().currentIndex;
    this._queue.update(q => q.filter((_, i) => i !== index));

    if (index === current) {
      // Se quita la que suena: parar y recolocar el índice.
      this.loadToken++;
      this.engine.stop();
      const next = this._queue()[index];
      if (next) {
        this.playAt(index);
      } else {
        this._state.set(INITIAL_PLAYBACK_STATE);
        this.mediaSession.clear();
      }
    } else if (index < current) {
      this.patch({ currentIndex: current - 1 });
    }
  }

  // ── Transporte ────────────────────────────────────────────────────────────

  /** Reproduce la pista en `index`, resolviendo su URL bajo demanda. */
  playAt(index: number): void {
    const item = this._queue()[index];
    if (!item) {
      return;
    }

    const token = ++this.loadToken;
    this.patch({
      currentIndex: index,
      status: TransportStatus.Loading,
      position: 0,
      duration: item.duration,
      error: null
    });
    this.mediaSession.setMetadata(item);

    // Comprobación previa de códec cuando se conoce el MIME por la extensión.
    const mime = guessAudioMime(item.file);
    if (mime && !this.engine.canPlay(mime)) {
      this.markUnplayable(index, 'Formato no soportado por el navegador');
      return;
    }

    this.resolver.resolve(item.file).subscribe({
      next: url => {
        if (token !== this.loadToken) {
          return; // Resolución obsoleta: ya se pidió otra pista.
        }
        this.engine.load(url);
        this.engine.play();
      },
      error: () => {
        if (token === this.loadToken) {
          this.markUnplayable(index, 'No se pudo obtener la pista de Kodi');
        }
      }
    });
  }

  /** Alterna play/pausa según el estado actual. */
  toggle(): void {
    const status = this._state().status;
    if (status === TransportStatus.Playing) {
      this.pause();
    } else if (status === TransportStatus.Paused) {
      this.resume();
    } else if (this._queue().length) {
      this.playAt(Math.max(0, this._state().currentIndex));
    }
  }

  resume(): void {
    if (this._state().currentIndex !== -1) {
      this.engine.play();
    }
  }

  pause(): void {
    this.engine.pause();
  }

  next(): void {
    const index = this._state().currentIndex;
    if (index + 1 < this._queue().length) {
      this.playAt(index + 1);
    }
  }

  previous(): void {
    const index = this._state().currentIndex;
    if (index > 0) {
      this.playAt(index - 1);
    } else {
      this.engine.seek(0);
      this.patch({ position: 0 });
    }
  }

  seek(seconds: number): void {
    this.engine.seek(seconds);
    this.patch({ position: seconds });
  }

  setVolume(volume: number): void {
    const clamped = Math.min(1, Math.max(0, volume));
    // Mover el volumen reactiva el sonido: no tiene sentido seguir silenciado.
    this.engine.setVolume(clamped);
    this.patch({ volume: clamped, isMute: false });
  }

  /** Silencia o restaura; `volume` conserva el nivel mientras está en silencio. */
  toggleMute(): void {
    const isMute = !this._state().isMute;
    this.engine.setVolume(isMute ? 0 : this._state().volume);
    this.patch({ isMute });
  }

  // ── Interno ───────────────────────────────────────────────────────────────

  private handleEnded(): void {
    const index = this._state().currentIndex;
    if (index + 1 < this._queue().length) {
      this.playAt(index + 1);
    } else {
      // Fin de la cola.
      this.patch({ status: TransportStatus.Idle, position: 0 });
      this.mediaSession.setPlaybackState('none');
    }
  }

  /** Marca la pista como no reproducible y salta a la siguiente si la hay. */
  private markUnplayable(index: number, message: string): void {
    this.patch({ status: TransportStatus.Error, error: message });
    this.mediaSession.setPlaybackState('none');

    if (index + 1 < this._queue().length) {
      this.playAt(index + 1);
    }
  }

  private patch(partial: Partial<PlaybackState>): void {
    this._state.update(state => ({ ...state, ...partial }));
  }
}
