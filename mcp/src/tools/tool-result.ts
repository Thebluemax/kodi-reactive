// ==========================================================================
// kodi-reactive-mcp — Resultado de tool
// ==========================================================================
// Envuelve el trabajo de una tool: lo que devuelve se convierte en contenido
// de texto MCP y un fallo (p.ej. un rechazo de Kodi) en un resultado con
// `isError`, en lugar de romper la sesión del agente.
// ==========================================================================

export interface ToolResult {
  [key: string]: unknown;
  content: { type: 'text'; text: string }[];
  isError?: boolean;
}

/** Ejecuta `work` y lo traduce a un resultado de tool MCP. */
export async function run(work: () => Promise<unknown>): Promise<ToolResult> {
  try {
    const data = await work();
    const text = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
    return { content: [{ type: 'text', text }] };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { content: [{ type: 'text', text: message }], isError: true };
  }
}
