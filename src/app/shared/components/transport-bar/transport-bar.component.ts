// ==========================================================================
// SHARED - Transport Bar (presentacional / dummy)
// ==========================================================================
// Barra de transporte reutilizable: seekbar + anterior/play-pausa/siguiente +
// tiempos. Sin inyeccion de dominio ni servicios: todo entra por inputs y sale
// por outputs. Trabaja en segundos (unidad comun), para que cualquier
// contenedor (reproductor local, mando de Kodi) la alimente mapeando su propio
// estado a este view-model.
// ==========================================================================

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal
} from '@angular/core';
import { IonButton, IonIcon, IonRange, IonSpinner } from '@ionic/angular/standalone';
import type { RangeCustomEvent } from '@ionic/angular';

import { SecondsToStringPipe } from '@shared/pipes/seconds-to-string.pipe';

@Component({
  selector: 'app-transport-bar',
  standalone: true,
  imports: [IonButton, IonIcon, IonRange, IonSpinner, SecondsToStringPipe],
  templateUrl: './transport-bar.component.html',
  styleUrl: './transport-bar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TransportBarComponent {
  /** Sonando (true) o en pausa/parado (false). */
  readonly isPlaying = input<boolean>(false);
  /** Resolviendo/cargando la pista: el play muestra spinner y el seek se bloquea. */
  readonly isLoading = input<boolean>(false);
  /** Posicion actual en segundos. */
  readonly position = input<number>(0);
  /** Duracion de la pista en segundos (0 = desconocida). */
  readonly duration = input<number>(0);
  /** Hay pista anterior a la que saltar. */
  readonly canPrevious = input<boolean>(true);
  /** Hay pista siguiente a la que saltar. */
  readonly canNext = input<boolean>(true);
  /** La pista admite buscar posicion. */
  readonly canSeek = input<boolean>(true);

  readonly playPause = output<void>();
  readonly previous = output<void>();
  readonly next = output<void>();
  /** Nueva posicion elegida, en segundos. */
  readonly seek = output<number>();

  readonly floor = Math.floor;

  /** Mientras se arrastra el tirador se congela el valor mostrado. */
  private readonly isSeeking = signal(false);
  private readonly frozenPosition = signal(0);

  /**
   * Posicion que pinta la barra. Al arrastrar se congela: sin esto, cada
   * actualizacion de `position` devolveria el tirador a la reproduccion real y
   * no se podria soltar donde uno quiere.
   */
  readonly displayPosition = computed(() =>
    this.isSeeking() ? this.frozenPosition() : this.position()
  );

  /** Sin duracion conocida no se puede situar el tirador: seek deshabilitado. */
  readonly seekDisabled = computed(
    () => this.isLoading() || !this.canSeek() || this.duration() <= 0
  );

  onPlayPause(): void {
    this.playPause.emit();
  }

  onPrevious(): void {
    this.previous.emit();
  }

  onNext(): void {
    this.next.emit();
  }

  onSeekStart(): void {
    this.isSeeking.set(true);
    this.frozenPosition.set(this.position());
  }

  onSeekEnd(event: Event): void {
    const value = (event as RangeCustomEvent).detail.value as number;
    this.seek.emit(value);
    this.isSeeking.set(false);
  }
}
