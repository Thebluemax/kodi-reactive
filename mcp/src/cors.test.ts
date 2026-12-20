import { test } from 'node:test';
import assert from 'node:assert/strict';

import { parseCorsOrigins } from './cors.js';

test('variable ausente o vacía: lista vacía (CORS desactivado)', () => {
  assert.deepEqual(parseCorsOrigins(undefined), []);
  assert.deepEqual(parseCorsOrigins(''), []);
  assert.deepEqual(parseCorsOrigins('  ,  , '), []);
});

test('un origen válido', () => {
  assert.deepEqual(parseCorsOrigins('http://localhost:4200'), [
    'http://localhost:4200'
  ]);
});

test('varios orígenes: se recortan los espacios y se respeta el orden', () => {
  assert.deepEqual(
    parseCorsOrigins(' http://localhost:4200 , http://192.168.1.10:8080,https://kodi.local '),
    ['http://localhost:4200', 'http://192.168.1.10:8080', 'https://kodi.local']
  );
});

test('se normaliza a lo que envía el navegador: minúsculas y sin puerto por defecto', () => {
  assert.deepEqual(parseCorsOrigins('HTTP://LocalHost:4200'), ['http://localhost:4200']);
  assert.deepEqual(parseCorsOrigins('http://kodi.local:80'), ['http://kodi.local']);
  assert.deepEqual(parseCorsOrigins('https://kodi.local:443'), ['https://kodi.local']);
});

test('los duplicados se descartan', () => {
  assert.deepEqual(
    parseCorsOrigins('http://a:1,HTTP://A:1,http://b:2,http://a:1'),
    ['http://a:1', 'http://b:2']
  );
});

test('rechaza el comodín * y lo explica nombrando la variable', () => {
  assert.throws(() => parseCorsOrigins('*'), (err: Error) => {
    assert.match(err.message, /MCP_CORS_ORIGINS/);
    assert.match(err.message, /comodines/);
    return true;
  });
});

test('rechaza el comodín aunque vaya dentro de una lista o de un host', () => {
  assert.throws(() => parseCorsOrigins('http://a:1,*'), /MCP_CORS_ORIGINS/);
  assert.throws(() => parseCorsOrigins('http://*.example.org'), /comodines/);
});

test('rechaza un valor con ruta, barra final, consulta o fragmento', () => {
  for (const bad of [
    'http://localhost:4200/app',
    'http://localhost:4200/',
    'http://localhost:4200?x=1',
    'http://localhost:4200#x'
  ]) {
    assert.throws(
      () => parseCorsOrigins(bad),
      (err: Error) => {
        assert.match(err.message, /MCP_CORS_ORIGINS/);
        assert.ok(err.message.includes(bad), `menciona el valor ${bad}`);
        return true;
      },
      bad
    );
  }
});

test('rechaza lo que no es un origen: sin esquema, otro esquema o con credenciales', () => {
  for (const bad of ['localhost', 'localhost:4200', 'ftp://host', 'http://u:p@host:1', 'no es url']) {
    assert.throws(() => parseCorsOrigins(bad), /MCP_CORS_ORIGINS/, bad);
  }
});

test('un valor inválido en la lista invalida toda la lista', () => {
  assert.throws(
    () => parseCorsOrigins('http://ok:1,http://mal:2/ruta'),
    /MCP_CORS_ORIGINS/
  );
});
