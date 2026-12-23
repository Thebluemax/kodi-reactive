// ==========================================================================
// SHARED - Columna del asistente
// ==========================================================================
// Si la columna está abierta y si la ventana da para ella. No se guarda entre
// recargas: recordarla abierta descargaría el asistente al arrancar.
// ==========================================================================

import { Injectable, InjectionToken, computed, inject, signal } from '@angular/core';

/** Por debajo, el asistente es una página. */
export const PANEL_MEDIA_QUERY = '(min-width: 1200px)';

export const PANEL_MEDIA = new InjectionToken<MediaQueryList>('PANEL_MEDIA', {
  providedIn: 'root',
  factory: () => window.matchMedia(PANEL_MEDIA_QUERY)
});

@Injectable({ providedIn: 'root' })
export class AssistantPanelService {
  private readonly media = inject(PANEL_MEDIA);
  private readonly _open = signal(false);
  private readonly _wide = signal(this.media.matches);

  readonly wide = this._wide.asReadonly();
  /** La columna se ve: está abierta y cabe. */
  readonly visible = computed(() => this._open() && this._wide());

  constructor() {
    this.media.addEventListener('change', event => this._wide.set(event.matches));
  }

  open(): void {
    this._open.set(true);
  }

  toggle(): void {
    this._open.update(open => !open);
  }
}
