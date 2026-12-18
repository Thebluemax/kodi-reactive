// ==========================================================================
// APPLICATION USE CASE - Get User Stats
// ==========================================================================

import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin } from 'rxjs';

import { ListenBrainzRepository } from '../../domain/repositories/listenbrainz.repository';
import { StatEntry, ActivityBucket, StatsRange } from '../../domain/entities/stats.entity';

/** Conjunto de estadisticas de un rango. `null` en un campo = sin calcular. */
export interface UserStats {
  readonly topArtists: StatEntry[] | null;
  readonly topReleases: StatEntry[] | null;
  readonly topRecordings: StatEntry[] | null;
  readonly activity: ActivityBucket[] | null;
}

@Injectable({
  providedIn: 'root'
})
export class GetUserStatsUseCase {
  private readonly repository = inject(ListenBrainzRepository);

  execute(user: string, range: StatsRange): Observable<UserStats> {
    return forkJoin({
      topArtists: this.repository.getTopArtists(user, range),
      topReleases: this.repository.getTopReleases(user, range),
      topRecordings: this.repository.getTopRecordings(user, range),
      activity: this.repository.getListeningActivity(user, range)
    });
  }
}
