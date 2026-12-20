import { AssistantError } from './assistant-error.entity';

describe('AssistantError', () => {
  it('lleva el tipo de fallo y el mensaje', () => {
    const error = new AssistantError('mcp-unauthorized', 'El token no es válido');

    expect(error.kind).toBe('mcp-unauthorized');
    expect(error.message).toBe('El token no es válido');
    expect(error.name).toBe('AssistantError');
  });

  it('es un Error y se reconoce con instanceof', () => {
    const error = new AssistantError('ollama-unreachable', 'no responde');

    expect(error instanceof Error).toBeTrue();
    expect(error instanceof AssistantError).toBeTrue();
  });

  it('conserva el fallo original como causa', () => {
    const original = new TypeError('Failed to fetch');

    const error = new AssistantError('mcp-unreachable', 'no se pudo contactar', { cause: original });

    expect(error.cause).toBe(original);
  });

  it('sin causa, no la inventa', () => {
    expect(new AssistantError('ollama-error', 'x').cause).toBeUndefined();
  });
});
