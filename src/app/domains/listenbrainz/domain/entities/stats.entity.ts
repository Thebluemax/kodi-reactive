// ==========================================================================
// DOMAIN ENTITY - Stats
// ==========================================================================
// Espejo de los endpoints de estadisticas de ListenBrainz:
//   GET /1/stats/user/{user_name}/artists | releases | recordings
//   GET /1/stats/user/{user_name}/listening-activity
// https://listenbrainz.readthedocs.io/en/latest/users/api/statistics.html
// ==========================================================================

/** Rango temporal admitido por los endpoints de estadisticas. */
export enum StatsRange {
  Week = 'week',
  Month = 'month',
  Year = 'year',
  AllTime = 'all_time'
}

/** Una entrada de un top: artista, album o grabacion, con sus escuchas. */
export interface StatEntry {
  /** Nombre a mostrar (artista, titulo de album o de grabacion). */
  readonly name: string;
  /** Artista asociado; vacio en el top de artistas. */
  readonly artistName: string;
  readonly listenCount: number;
}

/** Un tramo de la actividad de escucha (p. ej. un dia de la semana). */
export interface ActivityBucket {
  readonly label: string;
  readonly listenCount: number;
}

// ── Formas crudas ──────────────────────────────────────────────────────────

export interface ListenBrainzArtistStat {
  artist_name?: string;
  listen_count?: number;
}

export interface ListenBrainzReleaseStat {
  release_name?: string;
  artist_name?: string;
  listen_count?: number;
}

export interface ListenBrainzRecordingStat {
  track_name?: string;
  artist_name?: string;
  listen_count?: number;
}

export interface ListenBrainzActivityStat {
  time_range?: string;
  listen_count?: number;
}

export class StatEntryFactory {
  static fromArtist(raw: ListenBrainzArtistStat): StatEntry {
    return {
      name: raw.artist_name ?? '',
      artistName: '',
      listenCount: raw.listen_count ?? 0
    };
  }

  static fromRelease(raw: ListenBrainzReleaseStat): StatEntry {
    return {
      name: raw.release_name ?? '',
      artistName: raw.artist_name ?? '',
      listenCount: raw.listen_count ?? 0
    };
  }

  static fromRecording(raw: ListenBrainzRecordingStat): StatEntry {
    return {
      name: raw.track_name ?? '',
      artistName: raw.artist_name ?? '',
      listenCount: raw.listen_count ?? 0
    };
  }

  static fromActivity(raw: ListenBrainzActivityStat): ActivityBucket {
    return {
      label: raw.time_range ?? '',
      listenCount: raw.listen_count ?? 0
    };
  }
}
