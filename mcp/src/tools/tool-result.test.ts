import { test } from 'node:test';
import assert from 'node:assert/strict';

import { run } from './tool-result.js';

test('run serializa el resultado en JSON compacto, sin sangrías ni saltos de línea', async () => {
  const res = await run(async () => ({ items: [{ id: 1, title: 'Tema' }], total: 1 }));

  assert.equal(res.content[0].text, '{"items":[{"id":1,"title":"Tema"}],"total":1}');
});

test('run deja pasar un texto tal cual', async () => {
  const res = await run(async () => 'listo');

  assert.equal(res.content[0].text, 'listo');
});

test('run convierte un fallo en un resultado con isError', async () => {
  const res = await run(async () => {
    throw new Error('Invalid params');
  });

  assert.equal(res.isError, true);
  assert.equal(res.content[0].text, 'Invalid params');
});
