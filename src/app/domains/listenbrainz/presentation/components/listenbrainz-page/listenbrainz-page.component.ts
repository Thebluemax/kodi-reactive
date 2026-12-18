// ==========================================================================
// PRESENTATION - ListenBrainz Page (container)
// ==========================================================================
// Puerta de entrada de la seccion: si no hay usuario configurado, pide uno
// inline; si lo hay, muestra historial y estadisticas. Solo lectura.
// ==========================================================================

import { Component, ChangeDetectionStrategy, inject, signal } from '@angular/core';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonItem,
  IonInput,
  IonButton,
  IonIcon,
  IonLabel,
  IonSegment,
  IonSegmentButton,
  IonNote
} from '@ionic/angular/standalone';

import { ListenBrainzFacade } from '../../../application/listenbrainz.facade';
import { StatsRange } from '../../../domain/entities/stats.entity';
import { ListenHistoryComponent } from '../listen-history/listen-history.component';
import { ListenStatsComponent } from '../listen-stats/listen-stats.component';

type Tab = 'history' | 'stats';

@Component({
  selector: 'app-listenbrainz-page',
  standalone: true,
  imports: [
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonItem,
    IonInput,
    IonButton,
    IonIcon,
    IonLabel,
    IonSegment,
    IonSegmentButton,
    IonNote,
    ListenHistoryComponent,
    ListenStatsComponent
  ],
  templateUrl: './listenbrainz-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ListenBrainzPageComponent {
  readonly facade = inject(ListenBrainzFacade);

  readonly tab = signal<Tab>('history');
  readonly draftUsername = signal<string>('');

  onSaveUsername(): void {
    const value = this.draftUsername().trim();
    if (value) {
      this.facade.setUsername(value);
    }
  }

  onChangeUser(): void {
    this.draftUsername.set(this.facade.username());
    this.facade.clearUsername();
  }

  onUsernameInput(event: CustomEvent): void {
    this.draftUsername.set((event.detail.value as string) ?? '');
  }

  onTabChange(event: CustomEvent): void {
    this.tab.set(event.detail.value as Tab);
  }

  onRangeChange(range: StatsRange): void {
    this.facade.setRange(range);
  }
}
