// ==========================================================================
// PRESENTATION - Favourites Page
// ==========================================================================

import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import {
  IonButton,
  IonContent,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonProgressBar,
  IonThumbnail
} from '@ionic/angular/standalone';

import { FavouritesFacade } from '../../../application/favourites.facade';
import { FavouriteToggleComponent } from '../favourite-toggle/favourite-toggle.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { AssetsPipe } from '@shared/pipes/assets.pipe';
import { NotificationService } from '@shared/services/notification.service';

@Component({
  selector: 'app-favourites-page',
  standalone: true,
  imports: [
    IonButton,
    IonContent,
    IonIcon,
    IonItem,
    IonLabel,
    IonList,
    IonProgressBar,
    IonThumbnail,
    AssetsPipe,
    EmptyStateComponent,
    FavouriteToggleComponent
  ],
  templateUrl: './favourites-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class FavouritesPageComponent {
  readonly facade = inject(FavouritesFacade);
  private readonly notifications = inject(NotificationService);

  /** Ionic reutiliza la página: se relee en cada entrada, no solo al crearla. */
  ionViewWillEnter(): void {
    this.facade.reload();
  }

  onPlay(path: string): void {
    this.facade.play(path).subscribe({
      error: () => void this.notifications.error('No se ha podido reproducir el favorito')
    });
  }
}
