// ==========================================================================
// DOMAIN REPOSITORY - ListenBrainz (Interface/Contract)
// ==========================================================================
// Contrato de SOLO LECTURA contra la API publica de ListenBrainz.
// No declara ninguna operacion de escritura: ni enviar escuchas, ni editar.
// ==========================================================================

import { Observable } from 'rxjs';
import { Listen } from '../entities/listen.entity';
import { StatEntry, ActivityBucket, StatsRange } from '../entities/stats.entity';

export abstract class ListenBrainzRepository {
  /**
   * Historial de escuchas, de la mas nueva a la mas antigua.
   * `before` pagina hacia atras (epoch en segundos de la ultima ya vista).
   */
  abstract getListens(user: string, before?: number): Observable<Listen[]>;

  /** Top de artistas. `null` = ListenBrainz aun no ha calculado el rango. */
  abstract getTopArtists(user: string, range: StatsRange): Observable<StatEntry[] | null>;

  /** Top de albumes. `null` = sin calcular todavia. */
  abstract getTopReleases(user: string, range: StatsRange): Observable<StatEntry[] | null>;

  /** Top de grabaciones. `null` = sin calcular todavia. */
  abstract getTopRecordings(user: string, range: StatsRange): Observable<StatEntry[] | null>;

  /** Actividad de escucha del rango. `null` = sin calcular todavia. */
  abstract getListeningActivity(
    user: string,
    range: StatsRange
  ): Observable<ActivityBucket[] | null>;
}
