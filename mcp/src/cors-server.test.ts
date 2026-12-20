import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { IncomingHttpHeaders } from 'node:http';

import { startServer, type RunningServer } from './server.js';
import type { Config } from './config.js';

const TOKEN = 'token-de-prueba-abcdef1234567890';
const LISTED = 'http://localhost:4200';
const OTHER_LISTED = 'http://192.168.1.10:8080';
const NOT_LISTED = 'http://evil.example.org';

function config(corsOrigins?: string[]): Config {
  return {
    kodi: { url: 'http://kodi.invalid:8080/jsonrpc' },
    server: { host: '127.0.0.1', port: 0, token: TOKEN, corsOrigins },
    listenBrainz: {
      apiUrl: 'https://api.listenbrainz.invalid',
      userAgent: 'kodi-reactive-mcp-test/0.0.0'
    }
  };
}

interface Reply {
  status: number;
  headers: IncomingHttpHeaders;
}

/**
 * Petición HTTP cruda. Devuelve estado y cabeceras en cuanto llegan y corta el
 * resto: el POST de `initialize` responde con un flujo SSE que no hace falta leer.
 */
function send(
  server: RunningServer,
  options: { method: string; headers?: Record<string, string>; body?: string }
): Promise<Reply> {
  const url = new URL(server.url);
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: url.hostname,
        port: url.port,
        path: url.pathname,
        method: options.method,
        headers: options.headers
      },
      res => {
        resolve({ status: res.statusCode ?? 0, headers: res.headers });
        res.destroy();
      }
    );
    req.on('error', reject);
    req.end(options.body);
  });
}

const INITIALIZE = JSON.stringify({
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: {
    protocolVersion: '2025-03-26',
    capabilities: {},
    clientInfo: { name: 'cors-test', version: '0' }
  }
});

const postHeaders = (extra: Record<string, string> = {}): Record<string, string> => ({
  'Content-Type': 'application/json',
  Accept: 'application/json, text/event-stream',
  ...extra
});

/** Arranca un servidor con esa lista, ejecuta el cuerpo y lo cierra. */
async function withServer(
  corsOrigins: string[] | undefined,
  body: (server: RunningServer) => Promise<void>
): Promise<void> {
  const server = await startServer(config(corsOrigins));
  try {
    await body(server);
  } finally {
    await server.close();
  }
}

const has = (headers: IncomingHttpHeaders, name: string): boolean =>
  headers[name.toLowerCase()] !== undefined;

const list = (value: string | string[] | undefined): string[] =>
  String(value ?? '')
    .split(',')
    .map(s => s.trim().toLowerCase())
    .filter(Boolean);

// -- Origen listado --------------------------------------------------------

test('origen listado con token: se refleja ese origen (no *) y se expone Mcp-Session-Id', async () => {
  await withServer([LISTED, OTHER_LISTED], async server => {
    const res = await send(server, {
      method: 'POST',
      headers: postHeaders({ Origin: LISTED, Authorization: `Bearer ${TOKEN}` }),
      body: INITIALIZE
    });

    assert.equal(res.status, 200);
    assert.equal(res.headers['access-control-allow-origin'], LISTED);
    assert.notEqual(res.headers['access-control-allow-origin'], '*');
    assert.ok(list(res.headers['vary']).includes('origin'), 'Vary: Origin');
    assert.ok(
      list(res.headers['access-control-expose-headers']).includes('mcp-session-id'),
      'Mcp-Session-Id expuesta'
    );
    // Y la sesión existe de verdad: es lo que la página podrá leer.
    assert.ok(has(res.headers, 'mcp-session-id'), 'el servidor devuelve la sesión');
  });
});

test('con varios orígenes listados, cada uno se refleja a sí mismo', async () => {
  await withServer([LISTED, OTHER_LISTED], async server => {
    for (const origin of [LISTED, OTHER_LISTED]) {
      const res = await send(server, {
        method: 'POST',
        headers: postHeaders({ Origin: origin, Authorization: `Bearer ${TOKEN}` }),
        body: INITIALIZE
      });
      assert.equal(res.headers['access-control-allow-origin'], origin);
    }
  });
});

// -- La autenticación no cambia -------------------------------------------

test('origen listado sin token: 401 CON cabeceras de CORS (la página puede leerlo)', async () => {
  await withServer([LISTED], async server => {
    const res = await send(server, {
      method: 'POST',
      headers: postHeaders({ Origin: LISTED }),
      body: INITIALIZE
    });

    assert.equal(res.status, 401);
    assert.equal(res.headers['access-control-allow-origin'], LISTED);
  });
});

test('origen listado con token incorrecto: 401 con cabeceras de CORS', async () => {
  await withServer([LISTED], async server => {
    const res = await send(server, {
      method: 'POST',
      headers: postHeaders({ Origin: LISTED, Authorization: 'Bearer incorrecto' }),
      body: INITIALIZE
    });

    assert.equal(res.status, 401);
    assert.equal(res.headers['access-control-allow-origin'], LISTED);
  });
});

test('estar en la lista no sustituye al token: sigue siendo obligatorio', async () => {
  await withServer([LISTED], async server => {
    const sinToken = await send(server, {
      method: 'POST',
      headers: postHeaders({ Origin: LISTED }),
      body: INITIALIZE
    });
    const conToken = await send(server, {
      method: 'POST',
      headers: postHeaders({ Origin: LISTED, Authorization: `Bearer ${TOKEN}` }),
      body: INITIALIZE
    });

    assert.equal(sinToken.status, 401);
    assert.equal(conToken.status, 200);
  });
});

// -- Preflight -------------------------------------------------------------

test('preflight de un origen listado: éxito SIN token, con métodos y cabeceras autorizados', async () => {
  await withServer([LISTED], async server => {
    const res = await send(server, {
      method: 'OPTIONS',
      headers: {
        Origin: LISTED,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'authorization, content-type, mcp-session-id'
      }
    });

    assert.equal(res.status, 204, 'éxito sin exigir token');
    assert.equal(res.headers['access-control-allow-origin'], LISTED);

    const methods = list(res.headers['access-control-allow-methods']);
    for (const m of ['get', 'post', 'delete', 'options']) {
      assert.ok(methods.includes(m), `método ${m}`);
    }
    const headers = list(res.headers['access-control-allow-headers']);
    for (const h of [
      'authorization',
      'content-type',
      'mcp-session-id',
      'mcp-protocol-version',
      'last-event-id'
    ]) {
      assert.ok(headers.includes(h), `cabecera ${h}`);
    }
    assert.ok(has(res.headers, 'access-control-max-age'), 'el navegador puede recordarlo');
  });
});

test('preflight de un origen NO listado: no autoriza ni origen, ni métodos, ni cabeceras', async () => {
  await withServer([LISTED], async server => {
    const res = await send(server, {
      method: 'OPTIONS',
      headers: {
        Origin: NOT_LISTED,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'authorization, content-type'
      }
    });

    assert.equal(has(res.headers, 'access-control-allow-origin'), false);
    assert.equal(has(res.headers, 'access-control-allow-methods'), false);
    assert.equal(has(res.headers, 'access-control-allow-headers'), false);
  });
});

// -- Origen no listado -----------------------------------------------------

test('origen no listado: sin cabeceras de CORS (el navegador bloquea la lectura)', async () => {
  await withServer([LISTED], async server => {
    const res = await send(server, {
      method: 'POST',
      headers: postHeaders({ Origin: NOT_LISTED, Authorization: `Bearer ${TOKEN}` }),
      body: INITIALIZE
    });

    assert.equal(has(res.headers, 'access-control-allow-origin'), false);
    assert.equal(has(res.headers, 'access-control-expose-headers'), false);
  });
});

test('origen no listado: la respuesta igualmente varía por origen (no se cachea la de otro)', async () => {
  await withServer([LISTED], async server => {
    const res = await send(server, {
      method: 'POST',
      headers: postHeaders({ Origin: NOT_LISTED }),
      body: INITIALIZE
    });

    assert.ok(list(res.headers['vary']).includes('origin'));
  });
});

test('petición sin cabecera Origin (cliente no navegador): sin cabeceras de CORS', async () => {
  await withServer([LISTED], async server => {
    const res = await send(server, {
      method: 'POST',
      headers: postHeaders({ Authorization: `Bearer ${TOKEN}` }),
      body: INITIALIZE
    });

    assert.equal(res.status, 200);
    assert.equal(has(res.headers, 'access-control-allow-origin'), false);
  });
});

test('un origen listado en otro esquema o puerto no cuenta como el listado', async () => {
  await withServer([LISTED], async server => {
    for (const origin of ['https://localhost:4200', 'http://localhost:4201']) {
      const res = await send(server, {
        method: 'POST',
        headers: postHeaders({ Origin: origin, Authorization: `Bearer ${TOKEN}` }),
        body: INITIALIZE
      });
      assert.equal(has(res.headers, 'access-control-allow-origin'), false, origin);
    }
  });
});

// -- Sin configuración, sin cambios ---------------------------------------

test('sin lista (variable ausente): ninguna cabecera de CORS, ni en peticiones ni en preflight', async () => {
  await withServer(undefined, async server => {
    const post = await send(server, {
      method: 'POST',
      headers: postHeaders({ Origin: LISTED, Authorization: `Bearer ${TOKEN}` }),
      body: INITIALIZE
    });
    const preflight = await send(server, {
      method: 'OPTIONS',
      headers: { Origin: LISTED, 'Access-Control-Request-Method': 'POST' }
    });

    for (const res of [post, preflight]) {
      assert.equal(has(res.headers, 'access-control-allow-origin'), false);
      assert.equal(has(res.headers, 'access-control-allow-methods'), false);
      assert.equal(has(res.headers, 'access-control-expose-headers'), false);
      assert.equal(has(res.headers, 'vary') && list(res.headers['vary']).includes('origin'), false);
    }
    assert.equal(post.status, 200, 'el servidor sigue funcionando igual');
  });
});

test('lista vacía: igual que sin variable', async () => {
  await withServer([], async server => {
    const res = await send(server, {
      method: 'POST',
      headers: postHeaders({ Origin: LISTED, Authorization: `Bearer ${TOKEN}` }),
      body: INITIALIZE
    });

    assert.equal(has(res.headers, 'access-control-allow-origin'), false);
  });
});
