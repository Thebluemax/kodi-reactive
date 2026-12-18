import { StatEntryFactory } from './stats.entity';

describe('StatEntryFactory', () => {
  it('mapea un artista (sin artista asociado)', () => {
    const entry = StatEntryFactory.fromArtist({ artist_name: 'Artist', listen_count: 12 });

    expect(entry).toEqual({ name: 'Artist', artistName: '', listenCount: 12 });
  });

  it('mapea un album con su artista', () => {
    const entry = StatEntryFactory.fromRelease({
      release_name: 'Album',
      artist_name: 'Artist',
      listen_count: 5
    });

    expect(entry).toEqual({ name: 'Album', artistName: 'Artist', listenCount: 5 });
  });

  it('mapea una grabacion con su artista', () => {
    const entry = StatEntryFactory.fromRecording({
      track_name: 'Song',
      artist_name: 'Artist',
      listen_count: 3
    });

    expect(entry).toEqual({ name: 'Song', artistName: 'Artist', listenCount: 3 });
  });

  it('mapea un tramo de actividad', () => {
    const bucket = StatEntryFactory.fromActivity({ time_range: 'Monday', listen_count: 7 });

    expect(bucket).toEqual({ label: 'Monday', listenCount: 7 });
  });

  it('usa valores por defecto cuando faltan campos', () => {
    expect(StatEntryFactory.fromArtist({})).toEqual({ name: '', artistName: '', listenCount: 0 });
  });
});
