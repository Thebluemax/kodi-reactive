// ==========================================================================
// DOMAIN ENTITY - Assistant Error
// ==========================================================================
// Los repositorios rechazan con un `AssistantError` para que la capa de
// presentación pueda decir QUÉ servicio ha fallado y qué comprobar, en lugar de
// un error genérico.
// ==========================================================================

export type AssistantErrorKind =
  /** No se pudo contactar con Ollama (red, URL o CORS: el navegador no lo distingue). */
  | 'ollama-unreachable'
  /** Ollama contestó con un error. */
  | 'ollama-error'
  /** No se pudo contactar con el servidor OpenAI-compatible (red, URL o CORS). */
  | 'openai-unreachable'
  /** El servidor OpenAI-compatible rechazó la API key. */
  | 'openai-unauthorized'
  /** El servidor OpenAI-compatible contestó con un error. */
  | 'openai-error'
  /** No se pudo contactar con el servidor MCP (red, URL o CORS). */
  | 'mcp-unreachable'
  /** El servidor MCP rechazó el token. */
  | 'mcp-unauthorized'
  /** El servidor MCP contestó con un error. */
  | 'mcp-error';

export class AssistantError extends Error {
  /** El fallo original, si lo hay. Propio: `lib` del proyecto es es2018 y `Error` aún no tiene `cause`. */
  readonly cause?: unknown;

  constructor(
    readonly kind: AssistantErrorKind,
    message: string,
    options?: { cause?: unknown }
  ) {
    super(message);
    this.name = 'AssistantError';
    this.cause = options?.cause;
  }
}
