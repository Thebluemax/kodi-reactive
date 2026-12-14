// ==========================================================================
// APPLICATION FACADE - ListenBrainz
// ==========================================================================
// Coordina los casos de uso de lectura con el estado de la vista. El estado
// vive aqui como signals. Distingue los cuatro casos que el spec exige
// separar: sin usuario, inexistente/privado, sin datos todavia, y fallo.
// ==========================================================================

import { Injectable, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';

import { ListenBrainzConfigService } from './listenbrainz-config.service';
import { GetListensUseCase } from './use-cases/get-listens.use-case';
import { GetUserStatsUseCase, UserStats } from './use-cases/get-user-stats.use-case';
import { Listen } from '../domain/entities/listen.entity';
import { StatsRange } from '../domain/entities/stats.entity';

/** Situacion de una vista, segun lo que el spec obliga a distinguir. */
export type ViewStatus =
  | 'no-username'
  | 'loading'
  | 'not-found' // usuario inexistente o con los datos en privado
  | 'empty' // existe pero no hay datos todavia
  | 'error'
  | 'ok';

export interface HistoryView {
  readonly status: ViewStatus;
  readonly listens: readonly Listen[];
  readonly canLoadMore: boolean;
  readonly loadingMore: boolean;
  readonly error: string;
}

export interface StatsView {
  readonly status: ViewStatus;
  readonly stats: UserStats | null;
  readonly error: string;
}

const EMPTY_HISTORY: HistoryView = {
  status: 'no-username',
  listens: [],
  canLoadMore: false,
  loadingMore: false,
  error: ''
};

const EMPTY_STATS: StatsView = {
  status: 'no-username',
  stats: null,
  error: ''
};

@Injectable({
  providedIn: 'root'
})
export class ListenBrainzFacade {
  private readonly config = inject(ListenBrainzConfigService);
  private readonly getListens = inject(GetListensUseCase);
  private readonly getStats = inject(GetUserStatsUseCase);
  private readonly destroyRef = inject(DestroyRef);

  // ── Estado ────────────────────────────────────────────────────────────
  private readonly history = signal<HistoryView>(EMPTY_HISTORY);
  private readonly stats = signal<StatsView>(EMPTY_STATS);
  private readonly selectedRange = signal<StatsRange>(StatsRange.Week);

  readonly username = computed(() => this.config.username());
  readonly historyView = this.history.asReadonly();
  readonly statsView = this.stats.asReadonly();
  readonly range = this.selectedRange.asReadonly();

  constructor() {
    // Al cambiar el usuario, se reinicia todo y, si hay usuario, se recarga.
    effect(() => {
      const user = this.config.username();

      if (!user) {
        this.history.set(EMPTY_HISTORY);
        this.stats.set(EMPTY_STATS);
        return;
      }

      // El rango no debe ser dependencia del effect: setRange ya recarga las
      // estadísticas por su cuenta, y leerlo aquí dispararía una carga doble.
      this.loadHistory(user);
      this.loadStats(user, untracked(() => this.selectedRange()));
    });
  }

  // ── Acciones de configuracion ───────────────────────────────────────────

  setUsername(username: string): void {
    this.config.setUsername(username);
  }

  clearUsername(): void {
    this.config.clearUsername();
  }

  // ── Acciones de vista ─────────────────────────────────────────────────

  setRange(range: StatsRange): void {
    if (range === this.selectedRange()) {
      return;
    }

    this.selectedRange.set(range);

    const user = this.config.username();
    if (user) {
      this.loadStats(user, range);
    }
  }

  retryHistory(): void {
    const user = this.config.username();
    if (user) {
      this.loadHistory(user);
    }
  }

  retryStats(): void {
    const user = this.config.username();
    if (user) {
      this.loadStats(user, this.selectedRange());
    }
  }

  loadMore(): void {
    const user = this.config.username();
    const current = this.history();

    if (!user || !current.canLoadMore || current.loadingMore) {
      return;
    }

    const oldest = current.listens[current.listens.length - 1]?.listenedAt;
    if (oldest === undefined) {
      return;
    }

    this.history.set({ ...current, loadingMore: true });

    this.getListens
      .execute(user, oldest)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: more => {
          // Evita duplicar la escucha pivote: `max_ts` es inclusivo.
          const known = new Set(current.listens.map(l => l.listenedAt));
          const added = more.filter(l => !known.has(l.listenedAt));

          this.history.set({
            ...current,
            listens: [...current.listens, ...added],
            canLoadMore: more.length > 0 && added.length > 0,
            loadingMore: false
          });
        },
        error: () => this.history.set({ ...current, loadingMore: false })
      });
  }

  // ── Carga ────────────────────────────────────────────────────────────

  private loadHistory(user: string): void {
    this.history.set({ ...EMPTY_HISTORY, status: 'loading' });

    this.getListens
      .execute(user)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: listens =>
          this.history.set({
            status: listens.length ? 'ok' : 'empty',
            listens,
            canLoadMore: listens.length > 0,
            loadingMore: false,
            error: ''
          }),
        error: (err: HttpErrorResponse) =>
          this.history.set(this.historyError(err))
      });
  }

  private loadStats(user: string, range: StatsRange): void {
    this.stats.set({ status: 'loading', stats: null, error: '' });

    this.getStats
      .execute(user, range)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: stats => this.stats.set(this.statsOk(stats)),
        error: (err: HttpErrorResponse) => this.stats.set(this.statsError(err))
      });
  }

  // ── Mapeo de estado ─────────────────────────────────────────────────────

  private statsOk(stats: UserStats): StatsView {
    // Todos los campos a null = ListenBrainz aun no ha calculado el rango.
    const allPending =
      stats.topArtists === null &&
      stats.topReleases === null &&
      stats.topRecordings === null &&
      stats.activity === null;

    return {
      status: allPending ? 'empty' : 'ok',
      stats,
      error: ''
    };
  }

  private historyError(err: HttpErrorResponse): HistoryView {
    return {
      ...EMPTY_HISTORY,
      status: this.isNotFound(err) ? 'not-found' : 'error',
      error: this.isNotFound(err) ? '' : this.message(err)
    };
  }

  private statsError(err: HttpErrorResponse): StatsView {
    return {
      status: this.isNotFound(err) ? 'not-found' : 'error',
      stats: null,
      error: this.isNotFound(err) ? '' : this.message(err)
    };
  }

  private isNotFound(err: HttpErrorResponse): boolean {
    return err.status === 404;
  }

  private message(err: HttpErrorResponse): string {
    return err.status === 429
      ? 'ListenBrainz ha limitado las peticiones. Espera un momento y reintenta.'
      : 'No se ha podido conectar con ListenBrainz.';
  }
}
