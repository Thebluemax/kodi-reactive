// ==========================================================================
// INFRASTRUCTURE - Connection Tokens
// ==========================================================================
// Cómo se enchufan los repositorios con la configuración y con el exterior, sin
// depender de la capa de aplicación (donde vivirá la configuración):
// - Los ajustes llegan como una función, para leer SIEMPRE el valor actual: el
//   usuario puede cambiar la URL o el token con el chat abierto.
// - `fetch` y la fábrica del transporte MCP son inyectables para poder probar
//   los repositorios sin red.
// ==========================================================================

import { InjectionToken } from '@angular/core';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';

export interface OllamaSettings {
  /** URL de Ollama, p. ej. `http://192.168.1.10:11434`. */
  readonly url: string;
}

export interface OpenAiSettings {
  /** URL base del servidor, p. ej. `http://192.168.1.10:1234/v1`. */
  readonly url: string;
  /** API key opcional; vacía = sin cabecera de autorización. */
  readonly apiKey: string;
}

export interface McpSettings {
  /** URL del endpoint MCP, p. ej. `http://192.168.1.10:3000/mcp`. */
  readonly url: string;
  readonly token: string;
}

export const OLLAMA_SETTINGS = new InjectionToken<() => OllamaSettings>('OLLAMA_SETTINGS');
export const OPENAI_SETTINGS = new InjectionToken<() => OpenAiSettings>('OPENAI_SETTINGS');
export const MCP_SETTINGS = new InjectionToken<() => McpSettings>('MCP_SETTINGS');

/** `fetch` con el que hablan Ollama, el servidor OpenAI-compatible y el servidor MCP. */
export const ASSISTANT_FETCH = new InjectionToken<typeof fetch>('ASSISTANT_FETCH', {
  providedIn: 'root',
  // Se resuelve al llamar, no al crear: así un `fetch` sustituido después sigue valiendo.
  factory: () => (input, init) => fetch(input, init)
});

/** Crea el transporte con el que el cliente MCP habla con el servidor. */
export type McpTransportFactory = (
  settings: McpSettings,
  fetchFn: typeof fetch
) => Transport;

export const MCP_TRANSPORT_FACTORY = new InjectionToken<McpTransportFactory>(
  'MCP_TRANSPORT_FACTORY',
  {
    providedIn: 'root',
    factory: () => (settings, fetchFn) =>
      new StreamableHTTPClientTransport(new URL(settings.url), {
        fetch: fetchFn,
        requestInit: { headers: { Authorization: `Bearer ${settings.token}` } }
      })
  }
);
