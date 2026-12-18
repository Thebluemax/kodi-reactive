// ==========================================================================
// DOMAIN ENTITY - Listen
// ==========================================================================
// Espejo de una escucha del endpoint publico de ListenBrainz:
//   GET /1/user/{user_name}/listens
// https://listenbrainz.readthedocs.io/en/latest/users/api/core.html
// ==========================================================================

/** Una escucha del historial del usuario. */
export interface Listen {
  /** Epoch en segundos de cuando se escucho; sirve tambien de cursor. */
  readonly listenedAt: number;
  readonly trackName: string;
  readonly artistName: string;
  readonly releaseName: string;
  /** MBID de la grabacion, si ListenBrainz lo resolvio. */
  readonly recordingMbid: string;
}

/** Forma cruda de una escucha tal como la devuelve ListenBrainz. */
export interface ListenBrainzListenResponse {
  listened_at?: number;
  track_metadata?: {
    track_name?: string;
    artist_name?: string;
    release_name?: string;
    mbid_mapping?: { recording_mbid?: string };
    additional_info?: { recording_mbid?: string };
  };
}

export class ListenFactory {
  static fromResponse(raw: ListenBrainzListenResponse): Listen {
    const meta = raw.track_metadata ?? {};

    return {
      listenedAt: raw.listened_at ?? 0,
      trackName: meta.track_name ?? '',
      artistName: meta.artist_name ?? '',
      releaseName: meta.release_name ?? '',
      recordingMbid:
        meta.mbid_mapping?.recording_mbid ??
        meta.additional_info?.recording_mbid ??
        ''
    };
  }

  static fromResponseList(rawList: ListenBrainzListenResponse[]): Listen[] {
    return rawList.map(raw => ListenFactory.fromResponse(raw));
  }
}
