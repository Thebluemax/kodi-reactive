import { TestBed } from '@angular/core/testing';
import { ApplicationRef, provideZonelessChangeDetection } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, of, throwError } from 'rxjs';

import { ListenBrainzFacade } from './listenbrainz.facade';
import { ListenBrainzConfigService } from './listenbrainz-config.service';
import { ListenBrainzRepository } from '../domain/repositories/listenbrainz.repository';
import { Listen } from '../domain/entities/listen.entity';
import { StatEntry, ActivityBucket, StatsRange } from '../domain/entities/stats.entity';

const STORAGE_KEY = 'listenbrainz-username';

class FakeRepository extends ListenBrainzRepository {
  listensByBefore = new Map<number | undefined, Listen[]>();
  listensError: HttpErrorResponse | null = null;
  artists: StatEntry[] | null = [];
  releases: StatEntry[] | null = [];
  recordings: StatEntry[] | null = [];
  activity: ActivityBucket[] | null = [];
  statsError: HttpErrorResponse | null = null;

  getListens(_user: string, before?: number): Observable<Listen[]> {
    if (this.listensError) {
      return throwError(() => this.listensError);
    }
    return of(this.listensByBefore.get(before) ?? []);
  }

  getTopArtists(): Observable<StatEntry[] | null> {
    return this.statsError ? throwError(() => this.statsError) : of(this.artists);
  }
  getTopReleases(): Observable<StatEntry[] | null> {
    return this.statsError ? throwError(() => this.statsError) : of(this.releases);
  }
  getTopRecordings(): Observable<StatEntry[] | null> {
    return this.statsError ? throwError(() => this.statsError) : of(this.recordings);
  }
  getListeningActivity(): Observable<ActivityBucket[] | null> {
    return this.statsError ? throwError(() => this.statsError) : of(this.activity);
  }
}

function listen(ts: number): Listen {
  return { listenedAt: ts, trackName: `t${ts}`, artistName: 'a', releaseName: '', recordingMbid: '' };
}

describe('ListenBrainzFacade', () => {
  let facade: ListenBrainzFacade;
  let repo: FakeRepository;
  let appRef: ApplicationRef;

  beforeEach(() => {
    localStorage.removeItem(STORAGE_KEY);
    repo = new FakeRepository();

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: ListenBrainzRepository, useValue: repo }
      ]
    });

    facade = TestBed.inject(ListenBrainzFacade);
    appRef = TestBed.inject(ApplicationRef);
  });

  afterEach(() => {
    localStorage.removeItem(STORAGE_KEY);
    TestBed.resetTestingModule();
  });

  function setUser(name: string): void {
    facade.setUsername(name);
    appRef.tick(); // dispara el effect que recarga al cambiar de usuario
  }

  it('sin usuario, las vistas arrancan en no-username', () => {
    appRef.tick();

    expect(facade.historyView().status).toBe('no-username');
    expect(facade.statsView().status).toBe('no-username');
  });

  it('al fijar un usuario carga historial y estadísticas', () => {
    repo.listensByBefore.set(undefined, [listen(200), listen(100)]);
    repo.artists = [{ name: 'X', artistName: '', listenCount: 5 }];

    setUser('alice');

    expect(facade.historyView().status).toBe('ok');
    expect(facade.historyView().listens.length).toBe(2);
    expect(facade.statsView().status).toBe('ok');
  });

  it('cambiar de usuario recarga', () => {
    repo.listensByBefore.set(undefined, [listen(10)]);
    setUser('alice');

    expect(facade.historyView().listens.length).toBe(1);

    repo.listensByBefore.set(undefined, [listen(20), listen(19)]);
    setUser('bob');

    expect(facade.historyView().listens.map(l => l.listenedAt)).toEqual([20, 19]);
  });

  it('loadMore añade escuchas más antiguas sin duplicar la pivote', () => {
    repo.listensByBefore.set(undefined, [listen(200), listen(100)]);
    setUser('alice');

    // max_ts es inclusivo: la respuesta repite la escucha pivote (100).
    repo.listensByBefore.set(100, [listen(100), listen(50)]);
    facade.loadMore();

    expect(facade.historyView().listens.map(l => l.listenedAt)).toEqual([200, 100, 50]);
  });

  it('historial vacío de un usuario que existe → empty', () => {
    repo.listensByBefore.set(undefined, []);
    setUser('alice');

    expect(facade.historyView().status).toBe('empty');
  });

  it('404 → not-found en ambas vistas', () => {
    repo.listensError = new HttpErrorResponse({ status: 404 });
    repo.statsError = new HttpErrorResponse({ status: 404 });
    setUser('ghost');

    expect(facade.historyView().status).toBe('not-found');
    expect(facade.statsView().status).toBe('not-found');
  });

  it('estadísticas sin calcular (todo null) → empty', () => {
    repo.listensByBefore.set(undefined, [listen(1)]);
    repo.artists = null;
    repo.releases = null;
    repo.recordings = null;
    repo.activity = null;
    setUser('alice');

    expect(facade.statsView().status).toBe('empty');
  });

  it('fallo de red → error con mensaje y retry que conserva el usuario', () => {
    repo.listensError = new HttpErrorResponse({ status: 0 });
    setUser('alice');

    expect(facade.historyView().status).toBe('error');
    expect(facade.historyView().error.length).toBeGreaterThan(0);
    expect(facade.username()).toBe('alice');

    // Al reintentar con la red ya disponible, carga.
    repo.listensError = null;
    repo.listensByBefore.set(undefined, [listen(1)]);
    facade.retryHistory();

    expect(facade.historyView().status).toBe('ok');
  });

  it('cambiar el rango recarga estadísticas', () => {
    repo.artists = [{ name: 'X', artistName: '', listenCount: 1 }];
    setUser('alice');

    expect(facade.range()).toBe(StatsRange.Week);

    repo.artists = [{ name: 'Y', artistName: '', listenCount: 2 }];
    facade.setRange(StatsRange.Year);

    expect(facade.range()).toBe(StatsRange.Year);
    expect(facade.statsView().stats?.topArtists?.[0].name).toBe('Y');
  });
});
