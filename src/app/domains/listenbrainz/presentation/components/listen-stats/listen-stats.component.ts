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
import { BarChartComponent } from '../bar-chart/bar-chart.component';

const RANGE_OPTIONS: ReadonlyArray<{ value: StatsRange; label: string }> = [
  { value: StatsRange.Week, label: 'Semana' },
  { value: StatsRange.Month, label: 'Mes' },
  { value: StatsRange.Year, label: 'Año' },
  { value: StatsRange.AllTime, label: 'Todo' }
];

@Component({
  selector: 'app-listen-stats',
  standalone: true,
  imports: [
    IonSegment,
    IonSegmentButton,
    IonLabel,
    IonSpinner,
    EmptyStateComponent,
    BarChartComponent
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

  private readonly topArtists = computed<StatEntry[]>(
    () => this.stats()?.topArtists ?? []
  );
  private readonly topReleases = computed<StatEntry[]>(
    () => this.stats()?.topReleases ?? []
  );
  private readonly topRecordings = computed<StatEntry[]>(
    () => this.stats()?.topRecordings ?? []
  );
  private readonly activity = computed<ActivityBucket[]>(
    () => this.stats()?.activity ?? []
  );

  // ── Series para los gráficos ───────────────────────────────────────────────
  readonly artistLabels = computed(() => this.topArtists().map(e => e.name));
  readonly artistValues = computed(() => this.topArtists().map(e => e.listenCount));
  readonly hasArtists = computed(() => this.artistLabels().length > 0);

  readonly releaseLabels = computed(() =>
    this.topReleases().map(e => (e.artistName ? `${e.name} · ${e.artistName}` : e.name))
  );
  readonly releaseValues = computed(() => this.topReleases().map(e => e.listenCount));
  readonly hasReleases = computed(() => this.releaseLabels().length > 0);

  readonly recordingLabels = computed(() =>
    this.topRecordings().map(e => (e.artistName ? `${e.name} · ${e.artistName}` : e.name))
  );
  readonly recordingValues = computed(() =>
    this.topRecordings().map(e => e.listenCount)
  );
  readonly hasRecordings = computed(() => this.recordingLabels().length > 0);

  readonly activityLabels = computed(() => this.activity().map(b => b.label));
  readonly activityValues = computed(() => this.activity().map(b => b.listenCount));
  readonly hasActivity = computed(() => this.activityLabels().length > 0);

  onRangeChange(event: CustomEvent): void {
    this.rangeChange.emit(event.detail.value as StatsRange);
  }
}
