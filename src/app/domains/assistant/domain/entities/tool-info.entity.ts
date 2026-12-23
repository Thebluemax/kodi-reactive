// ==========================================================================
// DOMAIN ENTITY - Tool Info
// ==========================================================================
// Una tool que se puede ofrecer al modelo. `inputSchema` es el JSON Schema de
// sus argumentos, y es lo que se entrega al modelo.
// ==========================================================================

export interface ToolInfo {
  readonly name: string;
  readonly description: string;
  /** JSON Schema de los argumentos (`{ type: 'object', properties, required }`). */
  readonly inputSchema: Readonly<Record<string, unknown>>;
}
