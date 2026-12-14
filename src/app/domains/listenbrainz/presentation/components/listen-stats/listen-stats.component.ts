// ==========================================================================
// PRESENTATION - Listen Stats
// ==========================================================================

import {
  Component,
  ChangeDetectionStrategy,
  computed,
  input,
  output
} from '@angular/core';
import {
  IonSegment,
  IonSegmentButton,
  IonLabel,
  IonSpinner
} from '@ionic/angular/standalone';

import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { StatsView } from '../../../application/listenbrainz.facade';
import {
  ActivityBucket,
  StatEntry,
  StatsRange
} from '../../../domain/entities/stats.entity';

const RANGE_OPTIONS: ReadonlyArray<{ value: StatsRange; label: string }> = [
  { value: StatsRange.Week, label: 'Semana' },
  { value: StatsRange.Month, label: 'Mes' },
  { value: StatsRange.Year, label: 'Año' },
  { value: StatsRange.AllTime, label: 'Todo' }
];

function maxCount(items: ReadonlyArray<{ listenCount: number }> | null): number {
  if (!items?.length) {
    return 0;
  }
  return items.reduce((max, item) => Math.max(max, item.listenCount), 0);
}

@Component({
  selector: 'app-listen-stats',
  standalone: true,
  imports: [
    IonSegment,
    IonSegmentButton,
    IonLabel,
    IonSpinner,
    EmptyStateComponent
  ],
  templateUrl: './listen-stats.component.html',
  styleUrl: './listen-stats.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ListenStatsComponent {
  readonly view = input.required<StatsView>();
  readonly range = input.required<StatsRange>();

  readonly rangeChange = output<StatsRange>();
  readonly retry = output<void>();

  readonly rangeOptions = RANGE_OPTIONS;

  private readonly stats = computed(() => this.view().stats);

  readonly topArtists = computed<StatEntry[]>(() => this.stats()?.topArtists ?? []);
  readonly topReleases = computed<StatEntry[]>(() => this.stats()?.topReleases ?? []);
  readonly topRecordings = computed<StatEntry[]>(
    () => this.stats()?.topRecordings ?? []
  );
  readonly activity = computed<ActivityBucket[]>(() => this.stats()?.activity ?? []);

  readonly maxArtists = computed(() => maxCount(this.topArtists()));
  readonly maxReleases = computed(() => maxCount(this.topReleases()));
  readonly maxRecordings = computed(() => maxCount(this.topRecordings()));
  readonly maxActivity = computed(() => maxCount(this.activity()));

  /** Porcentaje de llenado de una barra respecto al máximo del grupo. */
  barPct(count: number, max: number): number {
    if (max <= 0) {
      return 0;
    }
    // Mínimo visible del 4% para que un valor pequeño no quede invisible.
    return Math.max(4, Math.round((count / max) * 100));
  }

  onRangeChange(event: CustomEvent): void {
    this.rangeChange.emit(event.detail.value as StatsRange);
  }
}
