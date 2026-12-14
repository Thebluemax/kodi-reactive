import { ListenFactory } from './listen.entity';

describe('ListenFactory', () => {
  it('mapea los campos de track_metadata', () => {
    const listen = ListenFactory.fromResponse({
      listened_at: 1_700_000_000,
      track_metadata: {
        track_name: 'Song',
        artist_name: 'Artist',
        release_name: 'Album',
        mbid_mapping: { recording_mbid: 'rec-1' }
      }
    });

    expect(listen).toEqual({
      listenedAt: 1_700_000_000,
      trackName: 'Song',
      artistName: 'Artist',
      releaseName: 'Album',
      recordingMbid: 'rec-1'
    });
  });

  it('cae a additional_info cuando no hay mbid_mapping', () => {
    const listen = ListenFactory.fromResponse({
      listened_at: 1,
      track_metadata: { additional_info: { recording_mbid: 'rec-2' } }
    });

    expect(listen.recordingMbid).toBe('rec-2');
  });

  it('no deja campos undefined cuando faltan datos', () => {
    const listen = ListenFactory.fromResponse({});

    expect(listen).toEqual({
      listenedAt: 0,
      trackName: '',
      artistName: '',
      releaseName: '',
      recordingMbid: ''
    });
  });

  it('mapea una lista', () => {
    const listens = ListenFactory.fromResponseList([
      { listened_at: 2 },
      { listened_at: 1 }
    ]);

    expect(listens.map(l => l.listenedAt)).toEqual([2, 1]);
  });
});
