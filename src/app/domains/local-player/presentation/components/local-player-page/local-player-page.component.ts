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
  IonButtons,
  IonIcon,
  IonNote,
  IonImg
} from '@ionic/angular/standalone';

import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { TransportBarComponent } from '@shared/components/transport-bar/transport-bar.component';
import { SoundComponent } from '@domains/music/player';
import { SecondsToStringPipe } from '@shared/pipes/seconds-to-string.pipe';
import { AssetsPipe } from '@shared/pipes/assets.pipe';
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
    IonButtons,
    IonIcon,
    IonNote,
    IonImg,
    EmptyStateComponent,
    TransportBarComponent,
    SoundComponent,
    SecondsToStringPipe,
    AssetsPipe
  ],
  templateUrl: './local-player-page.component.html',
  styleUrl: './local-player-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LocalPlayerPageComponent {
  readonly facade = inject(LocalPlayerFacade);

  readonly Status = TransportStatus;
  readonly artistLabel = QueueItemFactory.artistLabel;

  readonly isPlaying = computed(
    () => this.facade.state().status === TransportStatus.Playing
  );
  readonly isLoading = computed(
    () => this.facade.state().status === TransportStatus.Loading
  );
  readonly totalDuration = computed(() =>
    this.facade.queue().reduce((sum, track) => sum + track.duration, 0)
  );
  readonly canNext = computed(
    () => this.facade.state().currentIndex + 1 < this.facade.queue().length
  );
}
