import { test } from 'node:test';
import assert from 'node:assert/strict';

import { ListenBrainzClient, ListenBrainzError } from '../../listenbrainz-client.js';
import type { FetchFn } from '../../kodi-client.js';
import type { ListenBrainzConfig } from '../../config.js';
import {
  SCORES,
  MAX_RECORDINGS_PER_LOOKUP,
  setFeedback,
  listFeedback,
  feedbackForRecordings
} from './feedback.js';

const CFG: ListenBrainzConfig = {
  apiUrl: 'https://api.listenbrainz.org',
  userAgent: 'test/1.0'
};

interface Call {
  url: string;
  method?: string;
  body?: unknown;
}

function clientOf(
  token: string | undefined,
  response: () => { status?: number; body?: unknown }
): { lb: ListenBrainzClient; calls: Call[] } {
  const calls: Call[] = [];
  const fetchFn = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({
      url: String(url),
      method: init?.method,
      body: init?.body ? JSON.parse(init.body as string) : undefined
    });
    const r = response();
    const status = r.status ?? 200;
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: new Headers(),
      json: async () => r.body,
      text: async () => JSON.stringify(r.body ?? '')
    } as unknown as Response;
  }) as FetchFn;

  const lb = new ListenBrainzClient(
    { ...CFG, token },
    { fetchFn, now: () => 0, sleep: async () => {} }
  );
  return { lb, calls };
}

test('setFeedback love: POST recording-feedback con score 1', async () => {
  const { lb, calls } = clientOf('tok', () => ({ body: { status: 'ok' } }));
  await setFeedback(lb, 'rec-mbid', SCORES.love);

  assert.equal(calls[0].method, 'POST');
  assert.ok(calls[0].url.endsWith('/1/feedback/recording-feedback'));
  assert.deepEqual(calls[0].body, { recording_mbid: 'rec-mbid', score: 1 });
});

test('setFeedback hate y clear usan su score', async () => {
  const h = clientOf('tok', () => ({ body: {} }));
  await setFeedback(h.lb, 'r', SCORES.hate);
  assert.equal((h.calls[0].body as { score: number }).score, -1);

  const c = clientOf('tok', () => ({ body: {} }));
  await setFeedback(c.lb, 'r', SCORES.clear);
  assert.equal((c.calls[0].body as { score: number }).score, 0);
});

test('setFeedback sin token: falla nombrando LISTENBRAINZ_TOKEN, sin HTTP', async () => {
  const { lb, calls } = clientOf(undefined, () => ({ body: {} }));
  await assert.rejects(
    () => setFeedback(lb, 'r', SCORES.love),
    (e: unknown) => e instanceof ListenBrainzError && /LISTENBRAINZ_TOKEN/.test(e.message)
  );
  assert.equal(calls.length, 0);
});

test('listFeedback: GET get-feedback con score', async () => {
  const { lb, calls } = clientOf(undefined, () => ({ body: { feedback: [] } }));
  await listFeedback(lb, 'maxi', 1);

  assert.equal(calls[0].method, 'GET');
  assert.ok(calls[0].url.includes('/1/feedback/user/maxi/get-feedback'));
  assert.ok(calls[0].url.includes('score=1'));
});

test('feedbackForRecordings: GET con recording_mbids csv', async () => {
  const { lb, calls } = clientOf(undefined, () => ({ body: { feedback: [] } }));
  await feedbackForRecordings(lb, 'maxi', ['a', 'b', 'c']);

  assert.ok(calls[0].url.includes('/get-feedback-for-recordings'));
  assert.ok(calls[0].url.includes('recording_mbids=a%2Cb%2Cc'));
});

test('feedbackForRecordings rechaza lotes grandes sin emitir HTTP', async () => {
  const { lb, calls } = clientOf(undefined, () => ({ body: {} }));
  const many = Array.from({ length: MAX_RECORDINGS_PER_LOOKUP + 1 }, (_, i) => `r${i}`);

  await assert.rejects(
    () => feedbackForRecordings(lb, 'maxi', many),
    (e: unknown) => e instanceof ListenBrainzError && /máximo/.test(e.message)
  );
  assert.equal(calls.length, 0);
});
