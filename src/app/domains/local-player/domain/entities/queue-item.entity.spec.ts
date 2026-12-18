import { QueueItemFactory } from './queue-item.entity';
import { Track } from '@domains/music/track/domain/entities/track.entity';

function track(partial: Partial<Track>): Track {
  return {
    songId: 1,
    title: 'Title',
    label: 'Label',
    album: 'Album',
    albumId: 10,
    artists: ['Artist'],
    artistIds: [5],
    trackNumber: 1,
    duration: 180,
    year: 2020,
    file: '/music/song.flac',
    thumbnail: 'image://thumb/',
    lastPlayed: '',
    ...partial
  };
}

describe('QueueItemFactory', () => {
  it('mapea un Track a QueueItem con los campos esperados', () => {
    const item = QueueItemFactory.fromTrack(track({ songId: 7, title: 'Hey' }));

    expect(item.songId).toBe(7);
    expect(item.title).toBe('Hey');
    expect(item.file).toBe('/music/song.flac');
    expect(item.duration).toBe(180);
  });

  it('usa el label cuando el título está vacío', () => {
    const item = QueueItemFactory.fromTrack(track({ title: '', label: 'Fallback' }));

    expect(item.title).toBe('Fallback');
  });

  it('fromTracks descarta las pistas sin archivo (no reproducibles)', () => {
    const items = QueueItemFactory.fromTracks([
      track({ songId: 1, file: '/a.mp3' }),
      track({ songId: 2, file: '' }),
      track({ songId: 3, file: '/c.flac' })
    ]);

    expect(items.map(i => i.songId)).toEqual([1, 3]);
  });

  it('artistLabel une los artistas con coma', () => {
    const item = QueueItemFactory.fromTrack(track({ artists: ['A', 'B'] }));

    expect(QueueItemFactory.artistLabel(item)).toBe('A, B');
  });
});
