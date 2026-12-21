import { AssistantError, AssistantErrorKind } from '../domain/entities/assistant-error.entity';
import { describeAssistantError } from './describe-error';

describe('describeAssistantError', () => {
  function view(kind: AssistantErrorKind, message = 'detalle'): ReturnType<typeof describeAssistantError> {
    return describeAssistantError(new AssistantError(kind, message));
  }

  it('Ollama inaccesible: dice que falla Ollama y sugiere la URL y el origen', () => {
    const { title, hint } = view('ollama-unreachable');

    expect(title).toContain('Ollama');
    expect(hint).toContain('URL de Ollama');
    expect(hint).toContain('OLLAMA_ORIGINS');
  });

  it('servidor MCP inaccesible: dice que falla el servidor MCP y sugiere la URL y el origen', () => {
    const { title, hint } = view('mcp-unreachable');

    expect(title).toContain('servidor MCP');
    expect(hint).toContain('URL del servidor MCP');
    expect(hint).toContain('MCP_CORS_ORIGINS');
  });

  it('token rechazado: dice que el token no es válido', () => {
    const { title, hint } = view('mcp-unauthorized');

    expect(title).toBe('El token del servidor MCP no es válido');
    expect(hint).toContain('token');
  });

  it('distingue de qué servicio viene cada error', () => {
    expect(view('ollama-error').title).toContain('Ollama');
    expect(view('mcp-error').title).toContain('MCP');
  });

  it('conserva el texto original como detalle', () => {
    expect(view('mcp-error', 'HTTP 500').detail).toBe('HTTP 500');
  });
});
