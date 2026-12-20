import { test } from 'node:test';
import assert from 'node:assert/strict';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

import {
  extractBearer,
  tokensMatch,
  warnIfWeakToken,
  startServer,
  MIN_TOKEN_LENGTH
} from './server.js';
import type { Config } from './config.js';

// -- Unidades puras -------------------------------------------------------

test('extractBearer: extrae el token de una cabecera Bearer', () => {
  assert.equal(extractBearer('Bearer abc123'), 'abc123');
  assert.equal(extractBearer('bearer abc123'), 'abc123'); // case-insensitive (RFC 7235)
  assert.equal(extractBearer('abc123'), undefined);
  assert.equal(extractBearer(undefined), undefined);
});

test('tokensMatch: true solo con el token exacto', () => {
  assert.equal(tokensMatch('secreto-largo-123', 'secreto-largo-123'), true);
  assert.equal(tokensMatch('secreto-largo-123', 'secreto-largo-124'), false);
  assert.equal(tokensMatch('corto', 'secreto-largo-123'), false); // longitud distinta
});

test('warnIfWeakToken: avisa si el token es corto, calla si es largo', () => {
  const avisos: string[] = [];
  warnIfWeakToken('corto', m => avisos.push(m));
  assert.equal(avisos.length, 1);
  assert.match(avisos[0], /MCP_TOKEN/);

  avisos.length = 0;
  warnIfWeakToken('x'.repeat(MIN_TOKEN_LENGTH), m => avisos.push(m));
  assert.equal(avisos.length, 0);
});

// -- Integración: handshake + tools/list + token -------------------------

const TOKEN = 'token-de-prueba-abcdef1234567890';

function testConfig(): Config {
  return {
    kodi: { url: 'http://kodi.invalid:8080/jsonrpc' },
    // Puerto 0 = efímero; se construye el Config a mano para saltarse la
    // validación de puerto de loadConfig (que exige 1-65535).
    server: { host: '127.0.0.1', port: 0, token: TOKEN },
    listenBrainz: {
      apiUrl: 'https://api.listenbrainz.invalid',
      userAgent: 'kodi-reactive-mcp-test/0.0.0'
    }
  };
}

test('con token válido: handshake MCP y tools/list responde con kodi_ping', async () => {
  const server = await startServer(testConfig());
  const client = new Client({ name: 'test-client', version: '0.0.0' });
  const transport = new StreamableHTTPClientTransport(new URL(server.url), {
    requestInit: { headers: { Authorization: `Bearer ${TOKEN}` } }
  });

  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    const names = tools.map(t => t.name);
    assert.ok(names.includes('kodi_ping'), 'kodi_ping presente');
    for (const expected of [
      'kodi_playback_status',
      'kodi_play_pause',
      'kodi_stop',
      'kodi_next',
      'kodi_previous',
      'kodi_set_volume',
      'kodi_set_mute',
      'kodi_list_songs',
      'kodi_list_albums',
      'kodi_list_artists',
      'kodi_list_audio_genres',
      'kodi_list_movies',
      'kodi_list_tvshows',
      'kodi_list_seasons',
      'kodi_list_episodes',
      'kodi_list_video_genres',
      'kodi_play',
      'kodi_play_songs',
      'kodi_playlist_add',
      'kodi_playlist_clear',
      'kodi_playlist_remove',
      'kodi_remote_up',
      'kodi_remote_down',
      'kodi_remote_select',
      'kodi_remote_back',
      'kodi_remote_home',
      'kodi_list_favourites',
      'kodi_favourite_current',
      'kodi_unfavourite_current',
      'kodi_scan_audio_library',
      'kodi_scan_video_library',
      'kodi_clean_audio_library',
      'kodi_clean_video_library'
    ]) {
      assert.ok(names.includes(expected), `${expected} presente`);
    }
  } finally {
    await client.close();
    await server.close();
  }
});

test('el agente ve `confirm` obligatorio en las limpiezas y no en los escaneos', async () => {
  const server = await startServer(testConfig());
  const client = new Client({ name: 'test-client', version: '0.0.0' });
  const transport = new StreamableHTTPClientTransport(new URL(server.url), {
    requestInit: { headers: { Authorization: `Bearer ${TOKEN}` } }
  });

  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    const required = (name: string): string[] =>
      (tools.find(t => t.name === name)?.inputSchema.required as string[]) ?? [];

    assert.deepEqual(required('kodi_clean_audio_library'), ['confirm']);
    assert.deepEqual(required('kodi_clean_video_library'), ['confirm']);
    assert.deepEqual(required('kodi_scan_audio_library'), []);
    assert.deepEqual(required('kodi_scan_video_library'), []);
  } finally {
    await client.close();
    await server.close();
  }
});

const LISTENBRAINZ_TOOLS = [
  'listenbrainz_top_artists',
  'listenbrainz_top_releases',
  'listenbrainz_top_recordings',
  'listenbrainz_listening_activity',
  'listenbrainz_listens',
  'listenbrainz_user_playlists',
  'listenbrainz_playlists_created_for',
  'listenbrainz_get_playlist',
  'listenbrainz_create_playlist',
  'listenbrainz_playlist_add_items',
  'listenbrainz_playlist_remove_items',
  'listenbrainz_delete_playlist',
  'listenbrainz_set_feedback',
  'listenbrainz_list_loves',
  'listenbrainz_feedback_for_recordings'
];

/** Conecta un cliente MCP real al servidor de prueba y ejecuta `body`. */
async function withClient(
  body: (client: Client) => Promise<void>
): Promise<void> {
  const server = await startServer(testConfig());
  const client = new Client({ name: 'test-client', version: '0.0.0' });
  const transport = new StreamableHTTPClientTransport(new URL(server.url), {
    requestInit: { headers: { Authorization: `Bearer ${TOKEN}` } }
  });
  try {
    await client.connect(transport);
    await body(client);
  } finally {
    await client.close();
    await server.close();
  }
}

test('tools/list incluye las tools de ListenBrainz, cada una con descripción y esquema', async () => {
  await withClient(async client => {
    const { tools } = await client.listTools();

    for (const name of LISTENBRAINZ_TOOLS) {
      const tool = tools.find(t => t.name === name);
      assert.ok(tool, `${name} presente`);
      assert.ok(tool.description && tool.description.length > 10, `${name} con descripción`);
      assert.equal(tool.inputSchema.type, 'object', `${name} con esquema de entrada`);
    }
    // Las de Kodi siguen ahí: ListenBrainz se suma, no sustituye.
    assert.ok(tools.some(t => t.name === 'kodi_play_songs'));
  });
});

test('sin LISTENBRAINZ_TOKEN una escritura vuelve como error que nombra la variable', async () => {
  await withClient(async client => {
    const res = await client.callTool({
      name: 'listenbrainz_set_feedback',
      arguments: {
        recording_mbid: '11111111-2222-3333-4444-555555555555',
        feedback: 'love'
      }
    });

    assert.equal(res.isError, true);
    const text = (res.content as { text: string }[])[0].text;
    assert.match(text, /LISTENBRAINZ_TOKEN/);
    // La URL de la API de prueba no resuelve: si se hubiera intentado la
    // petición, el error hablaría de red, no de la variable que falta.
    assert.doesNotMatch(text, /ENOTFOUND|fetch failed|contactar/i);
  });
});

test('sin LISTENBRAINZ_USER ni argumento, una lectura pide el usuario', async () => {
  await withClient(async client => {
    const res = await client.callTool({
      name: 'listenbrainz_top_artists',
      arguments: { range: 'week' }
    });

    assert.equal(res.isError, true);
    assert.match((res.content as { text: string }[])[0].text, /LISTENBRAINZ_USER/);
  });
});

test('sin token: la conexión se rechaza', async () => {
  const server = await startServer(testConfig());
  const client = new Client({ name: 'test-client', version: '0.0.0' });
  const transport = new StreamableHTTPClientTransport(new URL(server.url));

  try {
    await assert.rejects(client.connect(transport));
  } finally {
    await client.close().catch(() => {});
    await server.close();
  }
});

test('con token incorrecto: la conexión se rechaza', async () => {
  const server = await startServer(testConfig());
  const client = new Client({ name: 'test-client', version: '0.0.0' });
  const transport = new StreamableHTTPClientTransport(new URL(server.url), {
    requestInit: { headers: { Authorization: 'Bearer token-equivocado' } }
  });

  try {
    await assert.rejects(client.connect(transport));
  } finally {
    await client.close().catch(() => {});
    await server.close();
  }
});
