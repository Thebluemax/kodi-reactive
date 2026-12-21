import { StreamableHTTPError } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { ErrorCode, McpError } from '@modelcontextprotocol/sdk/types.js';

import { AssistantError } from '../../domain/entities/assistant-error.entity';
import {
  classifyMcpError,
  classifyOllamaError,
  classifyOpenAiError,
  OpenAiHttpError,
  isAbortError,
  isNetworkFailure
} from './assistant-error-classifier';

const OLLAMA_URL = 'http://ollama.test:11434';
const MCP_URL = 'http://mcp.test:3000/mcp';

/** Lo que lanza `ollama-js` ante un estado HTTP de error. */
function ollamaResponseError(message: string, status: number): Error {
  return Object.assign(new Error(message), { status_code: status });
}

describe('assistant-error-classifier', () => {
  describe('detección', () => {
    it('reconoce el fallo de red de cada navegador y de Node', () => {
      for (const message of [
        'Failed to fetch',
        'NetworkError when attempting to fetch resource.',
        'Load failed',
        'fetch failed'
      ]) {
        expect(isNetworkFailure(new TypeError(message))).withContext(message).toBeTrue();
      }
    });

    it('un TypeError que NO es de red no se disfraza de problema de conexión', () => {
      expect(isNetworkFailure(new TypeError("Cannot read properties of undefined (reading 'x')"))).toBeFalse();
    });

    it('lo que no es un TypeError no es un fallo de red', () => {
      expect(isNetworkFailure(new Error('Failed to fetch'))).toBeFalse();
      expect(isNetworkFailure('Failed to fetch')).toBeFalse();
      expect(isNetworkFailure(null)).toBeFalse();
    });

    it('reconoce una cancelación por su nombre', () => {
      expect(isAbortError(new DOMException('abortado', 'AbortError'))).toBeTrue();
      expect(isAbortError(new Error('otro'))).toBeFalse();
      expect(isAbortError(null)).toBeFalse();
      expect(isAbortError(undefined)).toBeFalse();
    });
  });

  describe('Ollama', () => {
    it('un fallo de red es «ollama-unreachable», con la URL y la pista de OLLAMA_ORIGINS', () => {
      const error = classifyOllamaError(new TypeError('Failed to fetch'), OLLAMA_URL);

      expect(error.kind).toBe('ollama-unreachable');
      expect(error.message).toContain(OLLAMA_URL);
      expect(error.message).toContain('OLLAMA_ORIGINS');
    });

    it('dice las dos causas posibles (red o CORS), porque el navegador no las distingue', () => {
      const error = classifyOllamaError(new TypeError('Failed to fetch'), OLLAMA_URL);

      expect(error.message).toMatch(/red/);
      expect(error.message).toMatch(/origen/);
    });

    it('un 403 pide añadir el origen a OLLAMA_ORIGINS', () => {
      const error = classifyOllamaError(ollamaResponseError('forbidden', 403), OLLAMA_URL);

      expect(error.kind).toBe('ollama-error');
      expect(error.message).toContain('403');
      expect(error.message).toContain('OLLAMA_ORIGINS');
    });

    it('un 404 sugiere que falta el modelo', () => {
      const error = classifyOllamaError(ollamaResponseError("model 'x' not found", 404), OLLAMA_URL);

      expect(error.kind).toBe('ollama-error');
      expect(error.message).toContain("model 'x' not found");
      expect(error.message).toContain('ollama list');
    });

    it('otro estado se informa con su número y su mensaje', () => {
      const error = classifyOllamaError(ollamaResponseError('boom', 500), OLLAMA_URL);

      expect(error.kind).toBe('ollama-error');
      expect(error.message).toContain('HTTP 500');
      expect(error.message).toContain('boom');
    });

    it('un fallo desconocido no se pierde: se informa con su mensaje', () => {
      const error = classifyOllamaError(new Error('algo raro'), OLLAMA_URL);

      expect(error.kind).toBe('ollama-error');
      expect(error.message).toContain('algo raro');
    });

    it('conserva el fallo original como causa', () => {
      const original = new TypeError('Failed to fetch');

      expect(classifyOllamaError(original, OLLAMA_URL).cause).toBe(original);
    });

    it('un AssistantError ya clasificado se devuelve tal cual', () => {
      const already = new AssistantError('mcp-error', 'ya clasificado');

      expect(classifyOllamaError(already, OLLAMA_URL)).toBe(already);
    });
  });

  describe('servidor MCP', () => {
    it('un 401 es «mcp-unauthorized» y habla del token', () => {
      const error = classifyMcpError(new StreamableHTTPError(401, 'No autorizado'), MCP_URL);

      expect(error.kind).toBe('mcp-unauthorized');
      expect(error.message).toContain('token');
      expect(error.message).toContain('401');
    });

    it('un fallo de red es «mcp-unreachable», con la URL y la pista de MCP_CORS_ORIGINS', () => {
      const error = classifyMcpError(new TypeError('Failed to fetch'), MCP_URL);

      expect(error.kind).toBe('mcp-unreachable');
      expect(error.message).toContain(MCP_URL);
      expect(error.message).toContain('MCP_CORS_ORIGINS');
    });

    it('un 404 sugiere revisar que la URL acabe en /mcp', () => {
      const error = classifyMcpError(new StreamableHTTPError(404, 'Not Found'), MCP_URL);

      expect(error.kind).toBe('mcp-error');
      expect(error.message).toContain('/mcp');
    });

    it('otro estado HTTP se informa con su número', () => {
      const error = classifyMcpError(new StreamableHTTPError(500, 'Internal'), MCP_URL);

      expect(error.kind).toBe('mcp-error');
      expect(error.message).toContain('HTTP 500');
    });

    it('un error de protocolo MCP es «mcp-error» con su mensaje', () => {
      const error = classifyMcpError(new McpError(ErrorCode.InvalidParams, 'parámetros malos'), MCP_URL);

      expect(error.kind).toBe('mcp-error');
      expect(error.message).toContain('parámetros malos');
    });

    it('un tiempo de espera se dice como tal', () => {
      const error = classifyMcpError(new McpError(ErrorCode.RequestTimeout, 'timeout'), MCP_URL);

      expect(error.kind).toBe('mcp-error');
      expect(error.message).toContain('tardado demasiado');
    });

    it('un fallo desconocido no se pierde', () => {
      const error = classifyMcpError(new Error('raro'), MCP_URL);

      expect(error.kind).toBe('mcp-error');
      expect(error.message).toContain('raro');
    });

    it('un AssistantError ya clasificado se devuelve tal cual', () => {
      const already = new AssistantError('ollama-error', 'ya clasificado');

      expect(classifyMcpError(already, MCP_URL)).toBe(already);
    });
  });

  describe('classifyOpenAiError', () => {
    const URL = 'http://lm.test:1234/v1';

    it('un fallo de red es «inaccesible» con la pista de CORS', () => {
      const error = classifyOpenAiError(new TypeError('Failed to fetch'), URL);

      expect(error.kind).toBe('openai-unreachable');
      expect(error.message).toContain(URL);
      expect(error.message).toContain('CORS');
    });

    it('401 y 403 son API key inválida', () => {
      expect(classifyOpenAiError(new OpenAiHttpError(401, 'x'), URL).kind).toBe('openai-unauthorized');
      expect(classifyOpenAiError(new OpenAiHttpError(403, 'x'), URL).kind).toBe('openai-unauthorized');
    });

    it('404 sugiere la URL base y el modelo; 429, el límite; el resto, el estado', () => {
      expect(classifyOpenAiError(new OpenAiHttpError(404, 'x'), URL).message).toContain('/v1');
      expect(classifyOpenAiError(new OpenAiHttpError(429, 'x'), URL).message).toContain('límite de peticiones');
      expect(classifyOpenAiError(new OpenAiHttpError(503, 'caído'), URL).message).toContain('HTTP 503');
    });

    it('un AssistantError ya clasificado pasa tal cual', () => {
      const original = new AssistantError('openai-error', 'ya clasificado');

      expect(classifyOpenAiError(original, URL)).toBe(original);
    });

    it('cualquier otro fallo es un error genérico del servidor', () => {
      expect(classifyOpenAiError(new Error('raro'), URL).kind).toBe('openai-error');
    });
  });
});
