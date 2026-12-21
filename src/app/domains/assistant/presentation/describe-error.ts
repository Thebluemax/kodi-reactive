// ==========================================================================
// PRESENTATION - Errores de conexión legibles
// ==========================================================================
// Dice QUÉ servicio falla y qué comprobar. El navegador no distingue una red
// caída de un origen sin permiso (CORS), así que la pista menciona ambos.
// ==========================================================================

import { AssistantError } from '../domain/entities/assistant-error.entity';

export interface ErrorView {
  readonly title: string;
  readonly hint: string;
  /** Texto original del error, por si ayuda a diagnosticar. */
  readonly detail: string;
}

export function describeAssistantError(error: AssistantError): ErrorView {
  const detail = error.message;

  switch (error.kind) {
    case 'ollama-unreachable':
      return {
        title: 'No se puede contactar con Ollama',
        hint:
          'Comprueba la URL de Ollama en Ajustes y que Ollama admita el origen de esta app ' +
          '(variable OLLAMA_ORIGINS del equipo donde corre).',
        detail
      };
    case 'ollama-error':
      return {
        title: 'Ollama ha devuelto un error',
        hint: 'Comprueba que el modelo elegido está instalado en ese Ollama.',
        detail
      };
    case 'mcp-unreachable':
      return {
        title: 'No se puede contactar con el servidor MCP',
        hint:
          'Comprueba la URL del servidor MCP en Ajustes y que el servidor admita el origen ' +
          'de esta app (variable MCP_CORS_ORIGINS).',
        detail
      };
    case 'mcp-unauthorized':
      return {
        title: 'El token del servidor MCP no es válido',
        hint: 'Revisa el token en Ajustes: debe ser el MCP_TOKEN con el que arrancó el servidor.',
        detail
      };
    case 'mcp-error':
      return {
        title: 'El servidor MCP ha devuelto un error',
        hint: 'Mira el registro del servidor MCP para ver qué ha pasado.',
        detail
      };
  }
}
