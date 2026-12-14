import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest
} from '@angular/common/http/testing';

import {
  ListenBrainzHttpRepository,
  LISTENBRAINZ_API_URL
} from './listenbrainz-http.repository';
import { ListenBrainzConfigService } from '../../application/listenbrainz-config.service';
import { StatsRange } from '../../domain/entities/stats.entity';
import { StatEntry, ActivityBucket } from '../../domain/entities/stats.entity';
import { Listen } from '../../domain/entities/listen.entity';

describe('ListenBrainzHttpRepository', () => {
  let repository: ListenBrainzHttpRepository;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    // Sin proxy configurado: la base es el valor del entorno (LISTENBRAINZ_API_URL).
    localStorage.removeItem('listenbrainz-proxy-url');

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    });

    repository = TestBed.inject(ListenBrainzHttpRepository);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.removeItem('listenbrainz-proxy-url');
    TestBed.resetTestingModule();
  });

  describe('solo lectura', () => {
    it('getListens emite un GET sin cuerpo', () => {
      repository.getListens('alice').subscribe();

      const req = httpMock.expectOne(r => r.url === `${LISTENBRAINZ_API_URL}/user/alice/listens`);

      expect(req.request.method).toBe('GET');
      expect(req.request.body).toBeNull();
      req.flush({ payload: { listens: [] } });
    });

    it('ningún endpoint de estadísticas usa un método distinto de GET', () => {
      repository.getTopArtists('alice', StatsRange.Week).subscribe();
      repository.getTopReleases('alice', StatsRange.Week).subscribe();
      repository.getTopRecordings('alice', StatsRange.Week).subscribe();
      repository.getListeningActivity('alice', StatsRange.Week).subscribe();

      const reqs = httpMock.match(() => true);

      expect(reqs.length).toBe(4);
      reqs.forEach((req: TestRequest) => {
        expect(req.request.method).toBe('GET');
        req.flush({ payload: {} });
      });
    });
  });

  describe('getListens', () => {
    it('mapea las escuchas y pide el tamaño de página', () => {
      let listens: Listen[] = [];
      repository.getListens('alice').subscribe(r => (listens = r));

      const req = httpMock.expectOne(r => r.url.endsWith('/user/alice/listens'));

      expect(req.request.params.get('count')).toBe('25');
      expect(req.request.params.has('max_ts')).toBeFalse();

      req.flush({
        payload: {
          listens: [
            { listened_at: 200, track_metadata: { track_name: 'B', artist_name: 'X' } },
            { listened_at: 100, track_metadata: { track_name: 'A', artist_name: 'Y' } }
          ]
        }
      });

      expect(listens.map(l => l.listenedAt)).toEqual([200, 100]);
    });

    it('pagina hacia atrás con max_ts', () => {
      repository.getListens('alice', 100).subscribe();

      const req = httpMock.expectOne(r => r.url.endsWith('/user/alice/listens'));

      expect(req.request.params.get('max_ts')).toBe('100');
      req.flush({ payload: { listens: [] } });
    });
  });

  describe('estadísticas', () => {
    it('pide artistas con rango y cuenta', () => {
      let entries: StatEntry[] | null = [];
      repository.getTopArtists('alice', StatsRange.Month).subscribe(r => (entries = r));

      const req = httpMock.expectOne(r => r.url.endsWith('/stats/user/alice/artists'));

      expect(req.request.params.get('range')).toBe('month');
      expect(req.request.params.get('count')).toBe('25');

      req.flush({ payload: { artists: [{ artist_name: 'X', listen_count: 9 }] } });

      expect(entries).toEqual([{ name: 'X', artistName: '', listenCount: 9 }]);
    });

    it('un 204 se traduce a null (sin calcular todavía)', () => {
      let result: StatEntry[] | null = [];
      repository.getTopReleases('alice', StatsRange.AllTime).subscribe(r => (result = r));

      const req = httpMock.expectOne(r => r.url.endsWith('/stats/user/alice/releases'));
      req.flush(null, { status: 204, statusText: 'No Content' });

      expect(result).toBeNull();
    });

    it('mapea la actividad de escucha', () => {
      let activity: ActivityBucket[] | null = [];
      repository.getListeningActivity('alice', StatsRange.Week).subscribe(r => (activity = r));

      const req = httpMock.expectOne(r => r.url.endsWith('/stats/user/alice/listening-activity'));
      req.flush({ payload: { listening_activity: [{ time_range: 'Monday', listen_count: 4 }] } });

      expect(activity).toEqual([{ label: 'Monday', listenCount: 4 }]);
    });
  });

  it('usa la URL de proxy cuando está configurada', () => {
    TestBed.inject(ListenBrainzConfigService).setProxyUrl('https://mi-proxy.example/lb/');
    repository.getListens('alice').subscribe();

    const req = httpMock.expectOne(r =>
      r.url === 'https://mi-proxy.example/lb/1/user/alice/listens'
    );

    expect(req.request.method).toBe('GET');
    req.flush({ payload: { listens: [] } });
  });

  it('propaga un 404 como error', () => {
    let status = 0;
    repository.getListens('ghost').subscribe({
      error: (err: { status: number }) => (status = err.status)
    });

    const req = httpMock.expectOne(r => r.url.endsWith('/user/ghost/listens'));
    req.flush('not found', { status: 404, statusText: 'Not Found' });

    expect(status).toBe(404);
  });
});
