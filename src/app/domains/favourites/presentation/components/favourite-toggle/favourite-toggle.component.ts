// ==========================================================================
// PRESENTATION - Favourite Toggle
// ==========================================================================

import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input
} from '@angular/core';
import { IonButton, IonIcon } from '@ionic/angular/standalone';

import { FavouritesFacade } from '../../../application/favourites.facade';
import { NotificationService } from '@shared/services/notification.service';

@Component({
  selector: 'app-favourite-toggle',
  standalone: true,
  imports: [IonButton, IonIcon],
  templateUrl: './favourite-toggle.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class FavouriteToggleComponent implements OnInit {
  private readonly facade = inject(FavouritesFacade);
  private readonly notifications = inject(NotificationService);

  readonly title = input.required<string>();
  /** Ruta del archivo; sin ella no se ofrece la acción. */
  readonly path = input.required<string>();
  readonly thumbnail = input<string>('');
  /** Aspecto del botón, para igualarlo al de la barra donde se coloque. */
  readonly color = input<string>();
  readonly size = input<'small' | 'default'>('default');

  readonly isFavourite = computed(() => this.facade.isFavourite(this.path()));
  readonly isBusy = computed(
    () => this.facade.isPending(this.path()) || this.facade.isLoading()
  );
  readonly label = computed(() =>
    this.isFavourite() ? 'Quitar de favoritos' : 'Añadir a favoritos'
  );

  ngOnInit(): void {
    this.facade.ensureLoaded();
  }

  onToggle(): void {
    this.facade
      .setFavourite(
        { title: this.title(), path: this.path(), thumbnail: this.thumbnail() },
        !this.isFavourite()
      )
      .subscribe({
        error: () => void this.notifications.error('No se ha podido cambiar el favorito')
      });
  }
}
