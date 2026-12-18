// ==========================================================================
// PRESENTATION - Listen History
// ==========================================================================

import { Component, ChangeDetectionStrategy, input, output } from '@angular/core';
import {
  IonList,
  IonItem,
  IonLabel,
  IonNote,
  IonSpinner,
  IonInfiniteScroll,
  IonInfiniteScrollContent
} from '@ionic/angular/standalone';

import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { HistoryView } from '../../../application/listenbrainz.facade';

@Component({
  selector: 'app-listen-history',
  standalone: true,
  imports: [
    IonList,
    IonItem,
    IonLabel,
    IonNote,
    IonSpinner,
    IonInfiniteScroll,
    IonInfiniteScrollContent,
    EmptyStateComponent
  ],
  templateUrl: './listen-history.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ListenHistoryComponent {
  readonly view = input.required<HistoryView>();

  readonly loadMore = output<void>();
  readonly retry = output<void>();

  onInfinite(event: Event): void {
    this.loadMore.emit();
    // El scroll infinito espera a que se complete; el estado llega por signal.
    void (event.target as HTMLIonInfiniteScrollElement).complete();
  }

  /** Fecha legible a partir del epoch en segundos. */
  listenedAtLabel(listenedAt: number): string {
    return new Date(listenedAt * 1000).toLocaleString();
  }
}
