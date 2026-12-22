import {
  statsRange,
  compactActivity,
  compactFeedback,
  compactListens,
  compactLoves,
  compactPlaylist,
  compactPlaylists,
  compactTopArtists,
  compactTopRecordings,
  compactTopReleases
} from './listenbrainz-compact';

const MBID = '40313583-d07e-4ed3-a2db-1a6d3f63906e';
const LIMIT = 3000;

describe('respuestas compactas de ListenBrainz', () => {
  const metadata = { track_name: 'Heaven Knows (remix)', artist_name: 'Jon Hopkins' };

  it('historial: canción, artista, mbid del mapeo y la fecha para paginar', () => {
    const result = compactListens({
      listens: [
        {
          listened_at: 17,
          inserted_at: 18,
          track_metadata: { ...metadata, mbid_mapping: { recording_mbid: MBID } }
        }
      ]
    });

    expect(result.items as unknown[]).toEqual([
      { track: metadata.track_name, artist: metadata.artist_name, recording_mbid: MBID, listened_at: 17 }
    ]);
  });

  it('tops y actividad: nombres, recuentos y mbid', () => {
    const artist = { artist_name: 'X', listen_count: 2, artist_mbid: MBID, caa_id: 1 };
    const release = { release_name: 'R', artist_name: 'X', listen_count: 2, release_mbid: MBID };

    expect(compactTopArtists({ artists: [artist] }).items).toEqual([
      { artist: 'X', listens: 2, artist_mbid: MBID }
    ]);

    expect(compactTopReleases({ releases: [release] }).items).toEqual([
      { release: 'R', artist: 'X', listens: 2, release_mbid: MBID }
    ]);

    expect(
      compactActivity({ listening_activity: [{ time_range: 'lunes', listen_count: 4, to_ts: 1 }] })
        .items
    ).toEqual([{ period: 'lunes', listens: 4 }]);
  });

  it('traduce el año pedido y rechaza los que no hay', () => {
    const now = new Date(2026, 11, 22);

    expect(statsRange(undefined, 2025, now)).toBe('year');
    expect(statsRange('year', 2026, now)).toBe('this_year');
    expect(statsRange('week', undefined, now)).toBe('week');
    expect(() => statsRange('year', 2023, now)).toThrowError(/2023/);
    expect(() => statsRange(undefined, undefined, now)).toThrowError(/range o year/);
  });

  it('un top dice de qué fechas es', () => {
    const result = compactTopArtists({ from_ts: 1735689600, to_ts: 1767225600, artists: [] });

    expect(JSON.stringify(result)).toContain('"from":"2025-01-01","to":"2026-01-01"');
  });

  it('playlists: título, mbid sacado de la URL y día', () => {
    const playlist = {
      title: 'Daily Jams',
      identifier: `https://listenbrainz.org/playlist/${MBID}`,
      date: '2026-12-15T23:03:25+00:00',
      annotation: 'larga'
    };

    expect(compactPlaylists({ playlists: [{ playlist }], playlist_count: 9, offset: 0 })).toEqual({
      total: 9,
      offset: 0,
      items: [{ title: 'Daily Jams', mbid: MBID, date: '2026-12-15' }]
    });
  });

  it('una playlist conserva el orden y el mbid de cada grabación', () => {
    const track = [
      { title: 'A', creator: 'X', identifier: [`https://musicbrainz.org/recording/${MBID}`] }
    ];

    expect(compactPlaylist({ playlist: { title: 'P', track } }).items).toEqual([
      { track: 'A', artist: 'X', recording_mbid: MBID }
    ]);
  });

  it('favoritos y feedback: solo lo necesario', () => {
    const entry = { recording_mbid: MBID, score: 1, user_id: 'u', track_metadata: metadata };

    expect(compactLoves({ feedback: [entry], total_count: 1, offset: 0 }).items).toEqual([
      { track: metadata.track_name, artist: metadata.artist_name, recording_mbid: MBID }
    ]);

    expect(compactFeedback({ feedback: [entry] }).items).toEqual([{ recording_mbid: MBID, score: 1 }]);
  });

  it('con 25 elementos, el historial y los tops dejan entrar al menos 20', () => {
    const many = (item: object) => Array.from({ length: 25 }, () => item);
    const sizes = [
      compactListens({
        listens: many({ listened_at: 1771414109, recording_mbid: MBID, track_metadata: metadata })
      }),
      compactTopRecordings({
        recordings: many({ ...metadata, listen_count: 130701, recording_mbid: MBID })
      })
    ].map(result => JSON.stringify(result).length);

    for (const size of sizes) {
      expect((LIMIT / size) * 25).toBeGreaterThanOrEqual(20);
    }
  });

  it('una respuesta sin datos no rompe', () => {
    expect(compactListens({}).items).toEqual([]);
    expect(compactPlaylist({}).items).toEqual([]);
  });
});
