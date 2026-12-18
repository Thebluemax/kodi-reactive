// ==========================================================================
// INFRASTRUCTURE - ListenBrainz HTTP Repository
// ==========================================================================
// Unico punto de contacto con ListenBrainz. SOLO LECTURA: expone unicamente
// metodos GET contra la API publica, sin token ni cuerpo de envio. Aisla aqui
// la forma cruda de la API para que no se filtre al resto del dominio.
//
// Un 204 No Content significa que ListenBrainz aun no ha calculado ese rango;
// se mapea a `null` para distinguirlo de "calculado y vacio".
// ==========================================================================

import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import { environment } from 'src/environments/environment';
import { ListenBrainzRepository } from '../../domain/repositories/listenbrainz.repository';
import { ListenBrainzConfigService } from '../../application/listenbrainz-config.service';
import {
  Listen,
  ListenFactory,
  ListenBrainzListenResponse
} from '../../domain/entities/listen.entity';
import {
  StatEntry,
  ActivityBucket,
  StatsRange,
  StatEntryFactory,
  ListenBrainzArtistStat,
  ListenBrainzReleaseStat,
  ListenBrainzRecordingStat,
  ListenBrainzActivityStat
} from '../../domain/entities/stats.entity';

/**
 * Raiz por defecto de la API (valor del entorno). La base efectiva la resuelve
 * ListenBrainzConfigService: si hay proxy configurado manda ese, porque
 * ListenBrainz no envia cabeceras CORS. En desarrollo el entorno apunta al
 * proxy local (ops/proxy.js), que las anade.
 */
export const LISTENBRAINZ_API_URL = environment.listenBrainzApiUrl;

const LISTENS_PAGE_SIZE = 25;
const STATS_COUNT = 25;

interface ListensPayload {
  payload?: { listens?: ListenBrainzListenResponse[] };
}

interface ArtistsPayload {
  payload?: { artists?: ListenBrainzArtistStat[] };
}

interface ReleasesPayload {
  payload?: { releases?: ListenBrainzReleaseStat[] };
}

interface RecordingsPayload {
  payload?: { recordings?: ListenBrainzRecordingStat[] };
}

interface ActivityPayload {
  payload?: { listening_activity?: ListenBrainzActivityStat[] };
}

@Injectable({
  providedIn: 'root'
})
export class ListenBrainzHttpRepository extends ListenBrainzRepository {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ListenBrainzConfigService);

  getListens(user: string, before?: number): Observable<Listen[]> {
    const params: Record<string, string> = { count: String(LISTENS_PAGE_SIZE) };

    // Pagina hacia atras: la siguiente pagina son escuchas anteriores a la
    // ultima ya recibida. ListenBrainz no pagina por numero de pagina.
    if (before !== undefined) {
      params['max_ts'] = String(before);
    }

    return this.http
      .get<ListensPayload>(`${this.userUrl(user)}/listens`, { params })
      .pipe(map(res => ListenFactory.fromResponseList(res?.payload?.listens ?? [])));
  }

  getTopArtists(user: string, range: StatsRange): Observable<StatEntry[] | null> {
    return this.http
      .get<ArtistsPayload>(`${this.statsUrl(user)}/artists`, { params: this.statsParams(range) })
      .pipe(
        map(res =>
          res === null
            ? null
            : (res.payload?.artists ?? []).map(StatEntryFactory.fromArtist)
        )
      );
  }

  getTopReleases(user: string, range: StatsRange): Observable<StatEntry[] | null> {
    return this.http
      .get<ReleasesPayload>(`${this.statsUrl(user)}/releases`, { params: this.statsParams(range) })
      .pipe(
        map(res =>
          res === null
            ? null
            : (res.payload?.releases ?? []).map(StatEntryFactory.fromRelease)
        )
      );
  }

  getTopRecordings(user: string, range: StatsRange): Observable<StatEntry[] | null> {
    return this.http
      .get<RecordingsPayload>(`${this.statsUrl(user)}/recordings`, { params: this.statsParams(range) })
      .pipe(
        map(res =>
          res === null
            ? null
            : (res.payload?.recordings ?? []).map(StatEntryFactory.fromRecording)
        )
      );
  }

  getListeningActivity(user: string, range: StatsRange): Observable<ActivityBucket[] | null> {
    return this.http
      .get<ActivityPayload>(`${this.statsUrl(user)}/listening-activity`, {
        params: { range }
      })
      .pipe(
        map(res =>
          res === null
            ? null
            : (res.payload?.listening_activity ?? []).map(StatEntryFactory.fromActivity)
        )
      );
  }

  private statsParams(range: StatsRange): Record<string, string> {
    return { range, count: String(STATS_COUNT) };
  }

  private userUrl(user: string): string {
    return `${this.config.baseUrl()}/user/${encodeURIComponent(user)}`;
  }

  private statsUrl(user: string): string {
    return `${this.config.baseUrl()}/stats/user/${encodeURIComponent(user)}`;
  }
}
