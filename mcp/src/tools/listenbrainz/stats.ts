// ==========================================================================
// kodi-reactive-mcp — Tools de estadísticas de ListenBrainz (lectura)
// ==========================================================================
// Lectura de las estadísticas de escucha de un usuario: top de artistas,
// releases y recordings por rango, actividad de escucha e historial de
// escuchas. Todo público (sin token). Un 204 (rango aún no calculado) se
// reporta como "sin datos", distinto de un resultado calculado y vacío.
// ==========================================================================

import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import type { ListenBrainzClient } from '../../listenbrainz-client.js';
import { run, resolveUser } from './result.js';
import {
  STATS_NOT_COMPUTED,
  compactActivity,
  compactListens,
  compactTopArtists,
  compactTopRecordings,
  compactTopReleases,
  statsRange
} from '../../../../src/app/shared/utils/listenbrainz-compact.js';

/** Rangos que admite ListenBrainz (alineados con el front). */
export const RANGES = [
  'this_week',
  'this_month',
  'this_year',
  'week',
  'month',
  'year',
  'all_time'
] as const;
export type Range = (typeof RANGES)[number];

/** Devuelve el payload de una estadística, o el aviso de "sin datos" (204). */
async function stat(
  lb: ListenBrainzClient,
  path: string,
  query: Record<string, string | number | undefined>
): Promise<unknown> {
  const res = await lb.get<{ payload?: unknown }>(path, query);
  if (res === null) {
    return STATS_NOT_COMPUTED;
  }
  return res.payload ?? res;
}

/** Proyecta una estadística; el aviso de «sin datos» pasa tal cual. */
async function compacted(
  result: Promise<unknown>,
  compact: (payload: Record<string, unknown>) => unknown
): Promise<unknown> {
  const value = await result;
  return typeof value === 'string' ? value : compact((value ?? {}) as Record<string, unknown>);
}

const statsBase = (user: string) => `/1/stats/user/${encodeURIComponent(user)}`;

export function topArtists(
  lb: ListenBrainzClient,
  user: string,
  range: Range,
  count?: number
): Promise<unknown> {
  return stat(lb, `${statsBase(user)}/artists`, { range, count });
}

export function topReleases(
  lb: ListenBrainzClient,
  user: string,
  range: Range,
  count?: number
): Promise<unknown> {
  return stat(lb, `${statsBase(user)}/releases`, { range, count });
}

export function topRecordings(
  lb: ListenBrainzClient,
  user: string,
  range: Range,
  count?: number
): Promise<unknown> {
  return stat(lb, `${statsBase(user)}/recordings`, { range, count });
}

export function listeningActivity(
  lb: ListenBrainzClient,
  user: string,
  range: Range
): Promise<unknown> {
  return stat(lb, `${statsBase(user)}/listening-activity`, { range });
}

/** Historial de escuchas, paginado hacia atrás por `max_ts` (timestamp). */
export async function listens(
  lb: ListenBrainzClient,
  user: string,
  count?: number,
  maxTs?: number
): Promise<unknown> {
  const res = await lb.get<{ payload?: unknown }>(
    `/1/user/${encodeURIComponent(user)}/listens`,
    { count, max_ts: maxTs }
  );
  return res?.payload ?? res;
}

/** Registra las tools de estadísticas en el servidor MCP. */
export function registerStatsTools(
  server: McpServer,
  lb: ListenBrainzClient,
  defaultUser?: string
): void {
  const userArg = z
    .string()
    .optional()
    .describe('Usuario de ListenBrainz; si se omite, usa LISTENBRAINZ_USER.');
  const yearArg = z
    .number()
    .int()
    .optional()
    .describe('Año concreto que pidan (p. ej. 2025). Ponlo en vez de range.');
  const pick = (range: Range | undefined, year: number | undefined) =>
    statsRange(range, year, new Date()) as Range;
  const rangeArg = z.enum(RANGES).optional().describe(
    'Periodo. En curso: this_week, this_month, this_year. Anterior ya cerrado: week, month, year (year = el año pasado). all_time = todo. No hay otros años.'
  );
  const countArg = z
    .number()
    .int()
    .min(1)
    .max(100)
    .optional()
    .describe('Número máximo de resultados.');

  server.registerTool(
    'listenbrainz_top_artists',
    {
      description: 'Artistas más escuchados por un usuario en un rango.',
      inputSchema: { user: userArg, range: rangeArg, year: yearArg, count: countArg }
    },
    ({ user, range, year, count }) =>
      run(() => compacted(topArtists(lb, resolveUser(user, defaultUser), pick(range, year), count), compactTopArtists))
  );

  server.registerTool(
    'listenbrainz_top_releases',
    {
      description: 'Álbumes (releases) más escuchados por un usuario en un rango.',
      inputSchema: { user: userArg, range: rangeArg, year: yearArg, count: countArg }
    },
    ({ user, range, year, count }) =>
      run(() => compacted(topReleases(lb, resolveUser(user, defaultUser), pick(range, year), count), compactTopReleases))
  );

  server.registerTool(
    'listenbrainz_top_recordings',
    {
      description: 'Grabaciones (recordings) más escuchadas por un usuario en un rango.',
      inputSchema: { user: userArg, range: rangeArg, year: yearArg, count: countArg }
    },
    ({ user, range, year, count }) =>
      run(() => compacted(topRecordings(lb, resolveUser(user, defaultUser), pick(range, year), count), compactTopRecordings))
  );

  server.registerTool(
    'listenbrainz_listening_activity',
    {
      description:
        'Actividad de escucha de un usuario (escuchas por periodo) en un rango.',
      inputSchema: { user: userArg, range: rangeArg, year: yearArg }
    },
    ({ user, range, year }) =>
      run(() => compacted(listeningActivity(lb, resolveUser(user, defaultUser), pick(range, year)), compactActivity))
  );

  server.registerTool(
    'listenbrainz_listens',
    {
      description:
        'Historial de escuchas de un usuario. Para paginar hacia atrás, pasa ' +
        '`max_ts` (el timestamp de la escucha más antigua ya recibida).',
      inputSchema: {
        user: userArg,
        count: countArg,
        max_ts: z
          .number()
          .int()
          .positive()
          .optional()
          .describe('Timestamp Unix: devuelve escuchas anteriores a este.')
      }
    },
    ({ user, count, max_ts }) =>
      run(() => compacted(listens(lb, resolveUser(user, defaultUser), count, max_ts), compactListens))
  );
}
