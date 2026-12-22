// ==========================================================================
// SHARED - Respuestas compactas de ListenBrainz
// ==========================================================================
// La API devuelve cientos de caracteres por elemento y el modelo solo recibe
// los primeros 3000 de cada resultado. Aquí se deja lo que usa. Funciones
// puras: las comparten las tools nativas de la app y el servidor MCP (#317).
// ==========================================================================

// `object` en las firmas exportadas: el MCP entrega lo que devuelve su cliente.
type Raw = Record<string, any>;

/** Estadística que ListenBrainz aún no ha calculado (204). */
export const STATS_NOT_COMPUTED =
  'ListenBrainz todavía no ha calculado esta estadística para ese rango ' +
  '(sin datos aún). Prueba más tarde o con otro rango.';

/**
 * ListenBrainz solo calcula el año en curso y el anterior. El año pedido se
 * traduce aquí, para que el modelo no entregue los datos de otro.
 */
export function statsRange(range: string | undefined, year: number | undefined, now: Date): string {
  if (year === undefined) {
    if (!range) {
      throw new Error('Indica range o year.');
    }
    return range;
  }

  const current = now.getFullYear();
  if (year === current) return 'this_year';
  if (year === current - 1) return 'year';

  throw new Error(
    `ListenBrainz no da estadísticas de ${year}, solo de ${current - 1} y ${current}. ` +
      'Díselo al usuario y no consultes otro periodo en su lugar.'
  );
}

function list(value: unknown): Raw[] {
  return Array.isArray(value) ? value : [];
}

/** Último segmento de una URL de MusicBrainz o ListenBrainz. */
function mbidOf(identifier: unknown): string | undefined {
  const url = Array.isArray(identifier) ? identifier[0] : identifier;
  return typeof url === 'string' ? url.replace(/\/+$/, '').split('/').pop() : undefined;
}

/** Fechas que cubre una estadística, para que no se atribuya a otro periodo. */
function period(payload: Raw): Raw {
  const day = (ts: unknown) =>
    typeof ts === 'number' ? new Date(ts * 1000).toISOString().slice(0, 10) : undefined;
  return { from: day(payload['from_ts']), to: day(payload['to_ts']) };
}

function recording(entry: Raw): Raw {
  const meta: Raw = entry['track_metadata'] ?? {};
  return {
    track: meta['track_name'],
    artist: meta['artist_name'],
    recording_mbid:
      entry['recording_mbid'] ??
      meta['mbid_mapping']?.recording_mbid ??
      meta['additional_info']?.recording_mbid
  };
}

export function compactTopArtists(data: object) {
  const payload = data as Raw;
  return {
    ...period(payload),
    items: list(payload['artists']).map(a => ({
      artist: a['artist_name'],
      listens: a['listen_count'],
      artist_mbid: a['artist_mbid'] ?? undefined
    }))
  };
}

export function compactTopReleases(data: object) {
  const payload = data as Raw;
  return {
    ...period(payload),
    items: list(payload['releases']).map(r => ({
      release: r['release_name'],
      artist: r['artist_name'],
      listens: r['listen_count'],
      release_mbid: r['release_mbid'] ?? undefined
    }))
  };
}

export function compactTopRecordings(data: object) {
  const payload = data as Raw;
  return {
    ...period(payload),
    items: list(payload['recordings']).map(r => ({
      track: r['track_name'],
      artist: r['artist_name'],
      listens: r['listen_count'],
      recording_mbid: r['recording_mbid'] ?? undefined
    }))
  };
}

export function compactActivity(data: object) {
  const payload = data as Raw;
  return {
    items: list(payload['listening_activity']).map(b => ({
      period: b['time_range'],
      listens: b['listen_count']
    }))
  };
}

/** `listened_at` se conserva: es el `max_ts` de la página siguiente. */
export function compactListens(data: object) {
  const payload = data as Raw;
  return {
    items: list(payload['listens']).map(l => ({ ...recording(l), listened_at: l['listened_at'] }))
  };
}

export function compactPlaylists(data: object) {
  const response = data as Raw;
  return {
    total: response['playlist_count'],
    offset: response['offset'],
    items: list(response['playlists']).map(({ playlist }) => ({
      title: playlist?.title,
      mbid: mbidOf(playlist?.identifier),
      date: typeof playlist?.date === 'string' ? playlist.date.slice(0, 10) : undefined
    }))
  };
}

/** El orden de `items` es la posición que pide quitar elementos (desde 0). */
export function compactPlaylist(data: object) {
  const response = data as Raw;
  const playlist: Raw = response['playlist'] ?? {};
  const tracks = list(playlist['track']);
  return {
    title: playlist['title'],
    mbid: mbidOf(playlist['identifier']),
    total: tracks.length,
    items: tracks.map(t => ({
      track: t['title'],
      artist: t['creator'],
      recording_mbid: mbidOf(t['identifier'])
    }))
  };
}

export function compactLoves(data: object) {
  const response = data as Raw;
  return {
    total: response['total_count'],
    offset: response['offset'],
    items: list(response['feedback']).map(recording)
  };
}

export function compactFeedback(data: object) {
  const response = data as Raw;
  return {
    items: list(response['feedback']).map(f => ({
      recording_mbid: f['recording_mbid'],
      score: f['score']
    }))
  };
}
