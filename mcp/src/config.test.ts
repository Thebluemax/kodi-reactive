import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  loadConfig,
  DEFAULT_MCP_HOST,
  DEFAULT_MCP_PORT
} from './config.js';

test('falta KODI_URL: lanza nombrando la variable', () => {
  assert.throws(() => loadConfig({ MCP_TOKEN: 'secreto' }), /KODI_URL/);
});

test('falta MCP_TOKEN: lanza nombrando la variable', () => {
  assert.throws(
    () => loadConfig({ KODI_URL: 'http://kodi:8080/jsonrpc' }),
    /MCP_TOKEN/
  );
});

test('mínimo válido: aplica host y puerto por defecto', () => {
  const config = loadConfig({
    KODI_URL: 'http://kodi:8080/jsonrpc',
    MCP_TOKEN: 'secreto'
  });

  assert.equal(config.kodi.url, 'http://kodi:8080/jsonrpc');
  assert.equal(config.kodi.user, undefined);
  assert.equal(config.kodi.pass, undefined);
  assert.equal(config.server.host, DEFAULT_MCP_HOST);
  assert.equal(config.server.port, DEFAULT_MCP_PORT);
  assert.equal(config.server.token, 'secreto');
});

test('entorno completo: lee todos los valores', () => {
  const config = loadConfig({
    KODI_URL: 'http://192.168.1.10:8080/jsonrpc',
    KODI_USER: 'kodi',
    KODI_PASS: 'clave',
    MCP_HOST: '0.0.0.0',
    MCP_PORT: '9000',
    MCP_TOKEN: 'secreto'
  });

  assert.equal(config.kodi.user, 'kodi');
  assert.equal(config.kodi.pass, 'clave');
  assert.equal(config.server.host, '0.0.0.0');
  assert.equal(config.server.port, 9000);
});

test('KODI_URL malformada: lanza nombrando la variable', () => {
  assert.throws(
    () => loadConfig({ KODI_URL: 'no-es-una-url', MCP_TOKEN: 'secreto' }),
    /KODI_URL/
  );
});

test('MCP_PORT no numérico: lanza', () => {
  assert.throws(
    () =>
      loadConfig({
        KODI_URL: 'http://kodi:8080/jsonrpc',
        MCP_TOKEN: 'secreto',
        MCP_PORT: 'nope'
      }),
    /MCP_PORT/
  );
});

test('MCP_CORS_ORIGINS ausente: sin orígenes (CORS desactivado)', () => {
  const config = loadConfig({
    KODI_URL: 'http://kodi:8080/jsonrpc',
    MCP_TOKEN: 'secreto'
  });

  assert.deepEqual(config.server.corsOrigins, []);
});

test('MCP_CORS_ORIGINS se lee y se normaliza', () => {
  const config = loadConfig({
    KODI_URL: 'http://kodi:8080/jsonrpc',
    MCP_TOKEN: 'secreto',
    MCP_CORS_ORIGINS: 'http://localhost:4200, HTTP://192.168.1.10:8080'
  });

  assert.deepEqual(config.server.corsOrigins, [
    'http://localhost:4200',
    'http://192.168.1.10:8080'
  ]);
});

test('MCP_CORS_ORIGINS con * aborta el arranque nombrando la variable', () => {
  assert.throws(
    () =>
      loadConfig({
        KODI_URL: 'http://kodi:8080/jsonrpc',
        MCP_TOKEN: 'secreto',
        MCP_CORS_ORIGINS: '*'
      }),
    /MCP_CORS_ORIGINS/
  );
});
