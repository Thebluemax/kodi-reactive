// ==========================================================================
// PRESENTATION - Local Player Page
// ==========================================================================

import { Component, ChangeDetectionStrategy, computed, inject } from '@angular/core';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonButton,
  IonIcon,
  IonRange,
  IonList,
  IonItem,
  IonLabel,
  IonNote,
  IonSpinner
} from '@ionic/angular/standalone';

import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { SecondsToStringPipe } from '@shared/pipes/seconds-to-string.pipe';
import { LocalPlayerFacade } from '../../../application/local-player.facade';
import { TransportStatus } from '../../../domain/entities/playback-state.entity';
import { QueueItemFactory } from '../../../domain/entities/queue-item.entity';

@Component({
  selector: 'app-local-player-page',
  standalone: true,
  imports: [
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonButton,
    IonIcon,
    IonRange,
    IonList,
    IonItem,
    IonLabel,
    IonNote,
    IonSpinner,
    EmptyStateComponent,
    SecondsToStringPipe
  ],
  templateUrl: './local-player-page.component.html',
  styleUrl: './local-player-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LocalPlayerPageComponent {
  readonly facade = inject(LocalPlayerFacade);

  readonly Status = TransportStatus;
  readonly artistLabel = QueueItemFactory.artistLabel;
  readonly floor = Math.floor;

  readonly isPlaying = computed(
    () => this.facade.state().status === TransportStatus.Playing
  );
  readonly isLoading = computed(
    () => this.facade.state().status === TransportStatus.Loading
  );

  onSeek(event: CustomEvent): void {
    this.facade.seek(Number(event.detail.value));
  }

  onVolume(event: CustomEvent): void {
    this.facade.setVolume(Number(event.detail.value));
  }
}
