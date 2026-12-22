import {
  Component,
  ChangeDetectionStrategy,
  input,
  output
} from '@angular/core';
import { DecimalPipe } from '@angular/common';
import {
  IonContent,
  IonImg,
  IonList,
  IonItem,
  IonLabel,
  IonNote,
  IonButton,
  IonIcon,
  IonChip
} from '@ionic/angular/standalone';

import { Movie } from '../../../domain/entities/movie.entity';
import { FavouriteToggleComponent } from '@domains/favourites';
import { AssetsPipe } from '@shared/pipes/assets.pipe';
import { ArrayToStringPipe } from '@shared/pipes/array-to-string.pipe';
import { MediaPathComponent } from '@shared/components/media-path/media-path.component';

@Component({
  selector: 'app-movie-detail',
  standalone: true,
  imports: [
    FavouriteToggleComponent,
    IonContent,
    IonImg,
    IonList,
    IonItem,
    IonLabel,
    IonNote,
    IonButton,
    IonIcon,
    IonChip,
    AssetsPipe,
    MediaPathComponent,
    ArrayToStringPipe,
    DecimalPipe
  ],
  templateUrl: './movie-detail.component.html',
  styleUrl: './movie-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MovieDetailComponent {
  // Inputs
  readonly movie = input.required<Movie>();

  // Outputs
  readonly playMovie = output<void>();
  readonly addToQueue = output<void>();
  readonly actorSelected = output<string>();
  /**
   * El modal no se monta aqui: este componente se proyecta dentro del panel
   * lateral, que se saca a si mismo a document.body. Lo presenta el contenedor.
   */
  readonly editRequested = output<Movie>();
  /** Volver a pedir los datos al scraper, indicandole con que titulo buscar. */
  readonly refreshRequested = output<Movie>();
  /**
   * Traer de Kodi lo que tenga ahora. El re-scrapeo es asincrono: el metodo
   * vuelve enseguida y el trabajo lo hace Kodi por detras.
   */
  readonly reloadRequested = output<Movie>();

  onPlay(): void {
    this.playMovie.emit();
  }

  onAddToQueue(): void {
    this.addToQueue.emit();
  }

  onActorClick(actorName: string): void {
    this.actorSelected.emit(actorName);
  }

  formatRuntime(minutes: number): string {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
  }
}
