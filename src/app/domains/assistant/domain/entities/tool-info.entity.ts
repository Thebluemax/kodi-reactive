// ==========================================================================
// DOMAIN ENTITY - Tool Info
// ==========================================================================
// Una tool que el servidor MCP ofrece. `inputSchema` es el JSON Schema de sus
// argumentos tal como lo publica el servidor, y es lo que se entrega al modelo.
// ==========================================================================

export interface ToolInfo {
  readonly name: string;
  readonly description: string;
  /** JSON Schema de los argumentos (`{ type: 'object', properties, required }`). */
  readonly inputSchema: Readonly<Record<string, unknown>>;
}
