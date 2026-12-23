// ==========================================================================
// kodi-reactive-mcp — Tools de favoritos ("loves") de ListenBrainz
// ==========================================================================
// Feedback de grabaciones: marcar love (1), hate (-1) o quitar la marca (0)
// —con token—, y leer los favoritos de un usuario o el feedback de una lista
// de grabaciones —sin token—.
// ==========================================================================

import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import { ListenBrainzError } from '../../listenbrainz-client.js';
import type { ListenBrainzClient } from '../../listenbrainz-client.js';
import { run, resolveUser } from './result.js';
import {
  compactFeedback,
  compactLoves
} from '../../../../src/app/shared/utils/listenbrainz-compact.js';

/** Valores de feedback que admite ListenBrainz. */
export const SCORES = { love: 1, hate: -1, clear: 0 } as const;
export type ScoreName = keyof typeof SCORES;

/**
 * La API avisa de que un GET con demasiadas grabaciones puede dar 502; el tope
 * recomendado es ~75 por petición.
 */
export const MAX_RECORDINGS_PER_LOOKUP = 75;

/** Marca una grabación como love/hate o quita la marca. */
export async function setFeedback(
  lb: ListenBrainzClient,
  recordingMbid: string,
  score: number
): Promise<unknown> {
  const result = await lb.post('/1/feedback/recording-feedback', {
    recording_mbid: recordingMbid,
    score
  });
  return result ?? mensajePorScore(score);
}

function mensajePorScore(score: number): string {
  if (score === SCORES.love) return 'Grabación marcada como favorita (love).';
  if (score === SCORES.hate) return 'Grabación marcada como rechazada (hate).';
  return 'Feedback de la grabación eliminado.';
}

/** Lista el feedback de un usuario; `score` 1 filtra solo los loves. */
export async function listFeedback(
  lb: ListenBrainzClient,
  user: string,
  score?: number,
  count?: number,
  offset?: number
): Promise<unknown> {
  return lb.get(`/1/feedback/user/${encodeURIComponent(user)}/get-feedback`, {
    score,
    count,
    offset,
    metadata: 'true'
  });
}

/** Consulta el feedback del usuario para una lista de grabaciones. */
export async function feedbackForRecordings(
  lb: ListenBrainzClient,
  user: string,
  recordingMbids: string[]
): Promise<unknown> {
  if (recordingMbids.length > MAX_RECORDINGS_PER_LOOKUP) {
    throw new ListenBrainzError(
      `Demasiadas grabaciones (${recordingMbids.length}); el máximo por ` +
        `consulta es ${MAX_RECORDINGS_PER_LOOKUP}. Divídelas en lotes.`
    );
  }
  return lb.get(
    `/1/feedback/user/${encodeURIComponent(user)}/get-feedback-for-recordings`,
    { recording_mbids: recordingMbids.join(',') }
  );
}

/** Registra las tools de favoritos en el servidor MCP. */
export function registerFeedbackTools(
  server: McpServer,
  lb: ListenBrainzClient,
  defaultUser?: string
): void {
  const userArg = z
    .string()
    .optional()
    .describe('Usuario de ListenBrainz; si se omite, usa LISTENBRAINZ_USER.');

  server.registerTool(
    'listenbrainz_set_feedback',
    {
      description:
        'Marca una grabación como favorita (love), rechazada (hate) o quita ' +
        'la marca (clear). Requiere LISTENBRAINZ_TOKEN.',
      inputSchema: {
        recording_mbid: z.string().describe('Recording MBID de MusicBrainz.'),
        feedback: z
          .enum(['love', 'hate', 'clear'])
          .describe('love=favorito, hate=rechazo, clear=quitar.')
      }
    },
    ({ recording_mbid, feedback }) =>
      run(() => setFeedback(lb, recording_mbid, SCORES[feedback as ScoreName]))
  );

  server.registerTool(
    'listenbrainz_list_loves',
    {
      description:
        'Lista las grabaciones con love de un usuario (o con hate si score=-1).',
      inputSchema: {
        user: userArg,
        score: z
          .union([z.literal(1), z.literal(-1)])
          .optional()
          .describe('1=loves (por defecto si se omite nada), -1=hates.'),
        count: z.number().int().min(1).max(100).optional(),
        offset: z.number().int().min(0).optional()
      }
    },
    ({ user, score, count, offset }) =>
      run(async () =>
        compactLoves(
          (await listFeedback(lb, resolveUser(user, defaultUser), score ?? 1, count, offset)) as object
        )
      )
  );

  server.registerTool(
    'listenbrainz_feedback_for_recordings',
    {
      description:
        'Devuelve el feedback (score) de un usuario para una lista de ' +
        `grabaciones (máximo ${MAX_RECORDINGS_PER_LOOKUP} por consulta).`,
      inputSchema: {
        user: userArg,
        recording_mbids: z
          .array(z.string())
          .min(1)
          .describe('Lista de recording MBID a consultar.')
      }
    },
    ({ user, recording_mbids }) =>
      run(async () =>
        compactFeedback(
          (await feedbackForRecordings(lb, resolveUser(user, defaultUser), recording_mbids)) as object
        )
      )
  );
}
