// ==========================================================================
// kodi-reactive-mcp — punto de entrada
// ==========================================================================
// Scaffolding (issue #257): el paquete arranca y reutiliza los ficheros puros
// del front (enum `Methods` y la utilidad de envelope JSON-RPC). El cliente
// Kodi, el transporte HTTP/SSE y las tools llegan en issues posteriores
// (grupos 2-9 de openspec/changes/add-kodi-mcp/tasks.md).
// ==========================================================================

import { Methods } from '../../src/app/shared/enums/methods.js';
import { unwrapKodiResult } from '../../src/app/shared/utils/kodi-envelope.js';

// Comprobación de scaffolding: los símbolos reutilizados del front resuelven y
// tipan. `unwrapKodiResult` se referencia para fijar su firma en el build.
const _reuseCheck: {
  method: Methods;
  unwrap: typeof unwrapKodiResult;
} = {
  method: Methods.PlayerGetActivePlayers,
  unwrap: unwrapKodiResult
};

function main(): void {
  console.log(
    `kodi-reactive-mcp: scaffolding listo (reusa ${_reuseCheck.method}). ` +
      'Sin tools todavía.'
  );
}

main();
