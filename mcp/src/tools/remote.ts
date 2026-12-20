// ==========================================================================
// kodi-reactive-mcp — Tools de mando a distancia (Input.*)
// ==========================================================================
// Replica el mando de Kodi. Igual que InputKodiRepository del front, las
// acciones de Input viajan por el canal del mando: el mismo /jsonrpc con el
// sufijo de URL `?mediaplayer`.
// ==========================================================================

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import type { KodiClient } from '../kodi-client.js';

/** El mando habla con Kodi por su propio sufijo de URL. */
const REMOTE_OPTIONS = { urlSuffix: '?mediaplayer' } as const;

/** Acciones del mando: nombre de tool → método JSON-RPC `Input.*`. */
const ACTIONS: Record<string, { method: string; description: string }> = {
  kodi_remote_up: { method: 'Input.Up', description: 'Mando: arriba.' },
  kodi_remote_down: { method: 'Input.Down', description: 'Mando: abajo.' },
  kodi_remote_left: { method: 'Input.Left', description: 'Mando: izquierda.' },
  kodi_remote_right: { method: 'Input.Right', description: 'Mando: derecha.' },
  kodi_remote_select: { method: 'Input.Select', description: 'Mando: seleccionar (OK).' },
  kodi_remote_back: { method: 'Input.Back', description: 'Mando: atrás.' },
  kodi_remote_home: { method: 'Input.Home', description: 'Mando: ir al inicio.' },
  kodi_remote_context_menu: {
    method: 'Input.ContextMenu',
    description: 'Mando: menú contextual.'
  },
  kodi_remote_info: { method: 'Input.Info', description: 'Mando: información.' }
};

/** Emite una acción de `Input` por el canal del mando. */
export async function sendInput(
  kodi: KodiClient,
  method: string
): Promise<string> {
  await kodi.command(method, undefined, REMOTE_OPTIONS);
  return `Mando: ${method} enviado.`;
}

/** Envuelve una acción de tool: traduce un fallo a resultado de error MCP. */
async function run(
  work: () => Promise<unknown>
): Promise<{ content: { type: 'text'; text: string }[]; isError?: boolean }> {
  try {
    const data = await work();
    const text = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
    return { content: [{ type: 'text', text }] };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { content: [{ type: 'text', text: message }], isError: true };
  }
}

/** Registra las tools del mando a distancia en el servidor MCP. */
export function registerRemoteTools(server: McpServer, kodi: KodiClient): void {
  for (const [name, { method, description }] of Object.entries(ACTIONS)) {
    server.registerTool(name, { description }, () =>
      run(() => sendInput(kodi, method))
    );
  }
}

/** Nombres de las tools del mando (para tests y referencia). */
export const REMOTE_TOOL_NAMES = Object.keys(ACTIONS);
