// ==========================================================================
// APPLICATION - Audio Engine
// ==========================================================================
// Envoltura imperativa sobre un unico HTMLAudioElement. El facade le fija los
// callbacks y traduce sus eventos a signals. Se abstrae en una clase para
// poder sustituirla por una falsa en los tests (zoneless, sin red).
// ==========================================================================

import { Injectable } from '@angular/core';

export abstract class AudioEngine {
  // Callbacks que fija el facade; el motor los invoca ante cada evento.
  onTimeUpdate?: (positionSeconds: number) => void;
  onDuration?: (durationSeconds: number) => void;
  onEnded?: () => void;
  onError?: (message: string) => void;
  onPlaying?: () => void;
  onPaused?: () => void;

  abstract load(url: string): void;
  abstract play(): void;
  abstract pause(): void;
  abstract seek(seconds: number): void;
  abstract setVolume(volume: number): void;
  abstract stop(): void;
  /** `true` si el navegador declara que puede reproducir ese tipo MIME. */
  abstract canPlay(mimeType: string): boolean;
}

@Injectable({ providedIn: 'root' })
export class HtmlAudioEngine extends AudioEngine {
  private readonly audio: HTMLAudioElement = new Audio();

  constructor() {
    super();
    this.audio.preload = 'auto';

    this.audio.addEventListener('timeupdate', () =>
      this.onTimeUpdate?.(this.audio.currentTime)
    );
    this.audio.addEventListener('loadedmetadata', () =>
      this.onDuration?.(Number.isFinite(this.audio.duration) ? this.audio.duration : 0)
    );
    this.audio.addEventListener('durationchange', () =>
      this.onDuration?.(Number.isFinite(this.audio.duration) ? this.audio.duration : 0)
    );
    this.audio.addEventListener('ended', () => this.onEnded?.());
    this.audio.addEventListener('playing', () => this.onPlaying?.());
    this.audio.addEventListener('pause', () => this.onPaused?.());
    this.audio.addEventListener('error', () =>
      this.onError?.(this.describeError())
    );
  }

  load(url: string): void {
    this.audio.src = url;
    this.audio.load();
  }

  play(): void {
    // play() devuelve una promesa que rechaza si el navegador no puede
    // reproducir; se traduce a error de pista.
    const result = this.audio.play();
    if (result && typeof result.catch === 'function') {
      result.catch(() => this.onError?.('No se pudo reproducir la pista'));
    }
  }

  pause(): void {
    this.audio.pause();
  }

  seek(seconds: number): void {
    this.audio.currentTime = seconds;
  }

  setVolume(volume: number): void {
    this.audio.volume = Math.min(1, Math.max(0, volume));
  }

  stop(): void {
    this.audio.pause();
    this.audio.removeAttribute('src');
    this.audio.load();
  }

  canPlay(mimeType: string): boolean {
    // '' = no sabe; lo tratamos como "podría", para no bloquear de más.
    return this.audio.canPlayType(mimeType) !== '';
  }

  private describeError(): string {
    switch (this.audio.error?.code) {
      case MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED:
        return 'Formato no soportado por el navegador';
      case MediaError.MEDIA_ERR_NETWORK:
        return 'Error de red al cargar la pista';
      case MediaError.MEDIA_ERR_DECODE:
        return 'No se pudo decodificar la pista';
      default:
        return 'No se pudo reproducir la pista';
    }
  }
}
