// ==========================================================================
// PRESENTATION - Listen Stats
// ==========================================================================

import { Component, ChangeDetectionStrategy, input, output } from '@angular/core';
import {
  IonSegment,
  IonSegmentButton,
  IonLabel,
  IonList,
  IonListHeader,
  IonItem,
  IonNote,
  IonSpinner
} from '@ionic/angular/standalone';

import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { StatsView } from '../../../application/listenbrainz.facade';
import { StatsRange } from '../../../domain/entities/stats.entity';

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
    IonList,
    IonListHeader,
    IonItem,
    IonNote,
    IonSpinner,
    EmptyStateComponent
  ],
  templateUrl: './listen-stats.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ListenStatsComponent {
  readonly view = input.required<StatsView>();
  readonly range = input.required<StatsRange>();

  readonly rangeChange = output<StatsRange>();
  readonly retry = output<void>();

  readonly rangeOptions = RANGE_OPTIONS;

  onRangeChange(event: CustomEvent): void {
    this.rangeChange.emit(event.detail.value as StatsRange);
  }
}
