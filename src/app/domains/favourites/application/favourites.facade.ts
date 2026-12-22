// ==========================================================================
// APPLICATION - Favourites Facade
// ==========================================================================
// Caché única de favoritos para todas las vistas. Lecturas y escrituras van
// por la misma cola: una carga antigua no puede pisar un cambio posterior.
// ==========================================================================

import { Injectable, computed, inject, signal } from '@angular/core';
import { AsyncSubject, EMPTY, Observable, Subject } from 'rxjs';
import { catchError, concatMap, finalize, switchMap, tap, timeout } from 'rxjs/operators';

import { Favourite } from '../domain/entities/favourite.entity';
import { GetFavouritesUseCase } from './use-cases/get-favourites.use-case';
import { SetFavouriteUseCase } from './use-cases/set-favourite.use-case';
import { PlayFavouriteUseCase } from './use-cases/play-favourite.use-case';

/** Una petición colgada no debe dejar la cola parada para siempre. */
const TIMEOUT_MS = 15_000;

@Injectable({
  providedIn: 'root'
})
export class FavouritesFacade {
  private readonly getFavourites = inject(GetFavouritesUseCase);
  private readonly setFavouriteUseCase = inject(SetFavouriteUseCase);
  private readonly playFavourite = inject(PlayFavouriteUseCase);

  private readonly _items = signal<Favourite[]>([]);
  private readonly _isLoading = signal(false);
  private readonly _loadError = signal('');
  private readonly _pending = signal<ReadonlySet<string>>(new Set());
  private loaded = false;

  private readonly queue = new Subject<Observable<unknown>>();

  readonly items = this._items.asReadonly();
  readonly isLoading = this._isLoading.asReadonly();
  readonly loadError = this._loadError.asReadonly();
  private readonly paths = computed(() => new Set(this._items().map(item => item.path)));

  constructor() {
    this.queue.pipe(concatMap(work => work)).subscribe();
  }

  isFavourite(path: string): boolean {
    return this.paths().has(path);
  }

  isPending(path: string): boolean {
    return this._pending().has(path);
  }

  /** Carga la lista solo si aún no se tiene ni se está pidiendo. */
  ensureLoaded(): void {
    if (!this.loaded && !this._isLoading()) {
      this.reload();
    }
  }

  reload(): void {
    this._isLoading.set(true);
    this.enqueue(
      this.fetch().pipe(finalize(() => this._isLoading.set(false)))
    );
  }

  /** Deja el elemento como se pide. Ignora la llamada si ya hay una en curso. */
  setFavourite(favourite: Favourite, desired: boolean): Observable<void> {
    const { path } = favourite;
    if (this.isPending(path)) {
      return EMPTY;
    }
    this.markPending(path, true);

    return this.enqueue(
      this.setFavouriteUseCase.execute(favourite, desired).pipe(
        timeout(TIMEOUT_MS),
        tap(items => this.store(items)),
        // Ante un fallo se relee para mostrar el estado real antes de avisar.
        catchError((error: unknown) =>
          this.fetch().pipe(
            catchError(() => EMPTY),
            switchMap(() => { throw error; }),
          )
        ),
        switchMap(() => [undefined]),
        finalize(() => this.markPending(path, false))
      )
    );
  }

  play(path: string): Observable<void> {
    return this.playFavourite.execute(path);
  }

  private fetch(): Observable<Favourite[]> {
    return this.getFavourites.execute().pipe(
      timeout(TIMEOUT_MS),
      tap({
        next: items => this.store(items),
        error: (error: Error) =>
          this._loadError.set(error.message || 'No se ha podido contactar con Kodi')
      })
    );
  }

  private store(items: Favourite[]): void {
    this.loaded = true;
    this._loadError.set('');
    this._items.set(items);
  }

  /** Encola el trabajo y devuelve su resultado a quien lo pidió. */
  private enqueue<T>(work: Observable<T>): Observable<T> {
    const result = new AsyncSubject<T>();
    // Con `tap(result)` a secas, RxJS da el error por no manejado.
    this.queue.next(
      work.pipe(
        tap({
          next: value => result.next(value),
          error: (error: unknown) => result.error(error),
          complete: () => result.complete()
        }),
        catchError(() => EMPTY)
      )
    );
    return result.asObservable();
  }

  private markPending(path: string, pending: boolean): void {
    this._pending.update(current => {
      const next = new Set(current);
      if (pending) {
        next.add(path);
      } else {
        next.delete(path);
      }
      return next;
    });
  }
}
