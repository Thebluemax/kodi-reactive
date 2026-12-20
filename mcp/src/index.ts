// ==========================================================================
// kodi-reactive-mcp — punto de entrada
// ==========================================================================
// Carga la configuración del entorno y arranca el servidor MCP. Las tools de
// dominio (reproducción, biblioteca, cola, mando, mantenimiento) se registran
// en issues posteriores; aquí el servidor ya responde al handshake MCP y a
// `tools/list` (lista vacía por ahora).
// ==========================================================================

import { loadConfig } from './config.js';
import { startServer, warnIfWeakToken } from './server.js';

async function main(): Promise<void> {
  const config = loadConfig();
  warnIfWeakToken(config.server.token);

  const server = await startServer(config);
  console.log(`kodi-reactive-mcp escuchando en ${server.url}`);

  const shutdown = (): void => {
    void server.close().finally(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`No se pudo arrancar el servidor MCP: ${message}`);
  process.exit(1);
});
