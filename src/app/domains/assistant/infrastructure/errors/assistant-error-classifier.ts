// ==========================================================================
// INFRASTRUCTURE - Assistant Error Classifier
// ==========================================================================
// Traduce los fallos de red y de protocolo a `AssistantError`, para que el chat
// diga QUÉ servicio ha fallado (Ollama, el servidor OpenAI-compatible o el servidor MCP) y qué comprobar.
//
// Un navegador NO distingue «la red está caída» de «el servidor no admite el
// origen de esta app» (CORS): ambos son un `fetch` que falla sin explicación. Por
// eso ese caso se describe con honestidad, con las dos causas y qué mirar en
// cada una. Lo que SÍ se distingue es el `401` del servidor MCP: este lo envía
// con cabeceras de CORS, así que la página puede leerlo.
// ==========================================================================

import { StreamableHTTPError } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { ErrorCode, McpError } from '@modelcontextprotocol/sdk/types.js';

import { AssistantError } from '../../domain/entities/assistant-error.entity';

/** Mensajes con los que los navegadores y Node dicen que `fetch` no llegó al servidor. */
const NETWORK_FAILURE = /failed to fetch|networkerror|load failed|network request failed|fetch failed/i;

/** `true` si el fallo es una cancelación pedida por nosotros, no un error. */
export function isAbortError(error: unknown): boolean {
  return (error as { name?: unknown } | null)?.name === 'AbortError';
}

/** `true` si `fetch` no pudo llegar al servidor (red, URL o CORS). */
export function isNetworkFailure(error: unknown): boolean {
  return error instanceof TypeError && NETWORK_FAILURE.test(error.message);
}

/** Estado HTTP de un `ResponseError` de Ollama, si el error es de ese tipo. */
function ollamaStatus(error: unknown): number | undefined {
  const status = (error as { status_code?: unknown } | null)?.status_code;
  return typeof status === 'number' ? status : undefined;
}

/** Respuesta HTTP no satisfactoria de un servidor OpenAI-compatible. */
export class OpenAiHttpError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
    this.name = 'OpenAiHttpError';
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Clasifica un fallo al hablar con Ollama. */
export function classifyOllamaError(error: unknown, url: string): AssistantError {
  if (error instanceof AssistantError) {
    return error;
  }

  if (isNetworkFailure(error)) {
    return new AssistantError(
      'ollama-unreachable',
      `No se pudo contactar con Ollama en ${url}. Puede ser la red o la URL, o que ` +
        'Ollama no admita el origen de esta app: en ese caso, añádelo a ' +
        'OLLAMA_ORIGINS y reinicia Ollama.',
      { cause: error }
    );
  }

  const status = ollamaStatus(error);
  if (status === 403) {
    return new AssistantError(
      'ollama-error',
      'Ollama ha rechazado el origen de esta app (HTTP 403). Añádelo a ' +
        'OLLAMA_ORIGINS y reinicia Ollama.',
      { cause: error }
    );
  }
  if (status === 404) {
    return new AssistantError(
      'ollama-error',
      `Ollama no encuentra el recurso (HTTP 404): ${messageOf(error)}. ` +
        'Si es un modelo, comprueba que está instalado (ollama list).',
      { cause: error }
    );
  }
  if (status !== undefined) {
    return new AssistantError(
      'ollama-error',
      `Ollama ha respondido con un error (HTTP ${status}): ${messageOf(error)}`,
      { cause: error }
    );
  }

  return new AssistantError('ollama-error', `Error al hablar con Ollama: ${messageOf(error)}`, {
    cause: error
  });
}

/** Clasifica un fallo al hablar con un servidor OpenAI-compatible. */
export function classifyOpenAiError(error: unknown, url: string): AssistantError {
  if (error instanceof AssistantError) {
    return error;
  }

  if (isNetworkFailure(error)) {
    return new AssistantError(
      'openai-unreachable',
      `No se pudo contactar con el servidor OpenAI-compatible en ${url}. Puede ser la ` +
        'red o la URL, o que el servidor no admita el origen de esta app (CORS).',
      { cause: error }
    );
  }

  if (error instanceof OpenAiHttpError) {
    const { status } = error;
    if (status === 401 || status === 403) {
      return new AssistantError(
        'openai-unauthorized',
        `El servidor OpenAI-compatible ha rechazado la API key (HTTP ${status}): ${error.message}`,
        { cause: error }
      );
    }
    if (status === 404) {
      return new AssistantError(
        'openai-error',
        `El servidor OpenAI-compatible no encuentra el recurso (HTTP 404): ${error.message}. ` +
          `Comprueba la URL base (${url}, suele acabar en /v1) y el nombre del modelo.`,
        { cause: error }
      );
    }
    if (status === 429) {
      return new AssistantError(
        'openai-error',
        `Se ha superado el límite de peticiones o la cuota del servidor (HTTP 429): ${error.message}`,
        { cause: error }
      );
    }
    return new AssistantError(
      'openai-error',
      `El servidor OpenAI-compatible ha respondido con un error (HTTP ${status}): ${error.message}`,
      { cause: error }
    );
  }

  return new AssistantError(
    'openai-error',
    `Error al hablar con el servidor OpenAI-compatible: ${messageOf(error)}`,
    { cause: error }
  );
}

/** Clasifica un fallo al hablar con el servidor MCP. */
export function classifyMcpError(error: unknown, url: string): AssistantError {
  if (error instanceof AssistantError) {
    return error;
  }

  if (error instanceof StreamableHTTPError) {
    if (error.code === 401) {
      return new AssistantError(
        'mcp-unauthorized',
        'El servidor MCP ha rechazado el token (HTTP 401). Comprueba el token en ' +
          'los ajustes del asistente.',
        { cause: error }
      );
    }
    if (error.code === 404) {
      return new AssistantError(
        'mcp-error',
        `El servidor MCP no encuentra ese recurso (HTTP 404). Comprueba que la ` +
          `URL (${url}) acaba en /mcp.`,
        { cause: error }
      );
    }
    return new AssistantError(
      'mcp-error',
      `El servidor MCP ha respondido con un error (HTTP ${error.code ?? '—'}): ${error.message}`,
      { cause: error }
    );
  }

  if (isNetworkFailure(error)) {
    return new AssistantError(
      'mcp-unreachable',
      `No se pudo contactar con el servidor MCP en ${url}. Puede ser la red o la ` +
        'URL, o que el servidor no admita el origen de esta app: en ese caso, ' +
        'añádelo a MCP_CORS_ORIGINS.',
      { cause: error }
    );
  }

  if (error instanceof McpError) {
    const timedOut = error.code === ErrorCode.RequestTimeout;
    return new AssistantError(
      'mcp-error',
      timedOut
        ? 'El servidor MCP ha tardado demasiado en responder.'
        : `El servidor MCP ha devuelto un error: ${error.message}`,
      { cause: error }
    );
  }

  return new AssistantError('mcp-error', `Error al hablar con el servidor MCP: ${messageOf(error)}`, {
    cause: error
  });
}
