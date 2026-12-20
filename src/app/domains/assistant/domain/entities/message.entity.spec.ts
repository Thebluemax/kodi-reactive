import { MessageFactory } from './message.entity';
import { ToolCall, ToolResult } from './tool-result.entity';

const call: ToolCall = { id: 'c1', name: 'kodi_list_songs', arguments: { genre: 'Pop' } };

describe('MessageFactory', () => {
  it('system y user llevan solo rol y contenido', () => {
    expect(MessageFactory.system('instrucciones')).toEqual({ role: 'system', content: 'instrucciones' });
    expect(MessageFactory.user('hola')).toEqual({ role: 'user', content: 'hola' });
  });

  it('assistant sin extras no lleva razonamiento ni tools', () => {
    const message = MessageFactory.assistant('respuesta');

    expect(message).toEqual({ role: 'assistant', content: 'respuesta' });
    expect('thinking' in message).toBeFalse();
    expect('toolCalls' in message).toBeFalse();
  });

  it('assistant conserva el razonamiento aparte de la respuesta', () => {
    const message = MessageFactory.assistant('respuesta', { thinking: 'pienso…' });

    expect(message.content).toBe('respuesta');
    expect(message.thinking).toBe('pienso…');
  });

  it('assistant conserva las tools que pide', () => {
    const message = MessageFactory.assistant('', { toolCalls: [call] });

    expect(message.toolCalls).toEqual([call]);
  });

  it('assistant descarta un razonamiento vacío y una lista de tools vacía', () => {
    const message = MessageFactory.assistant('x', { thinking: '', toolCalls: [] });

    expect('thinking' in message).toBeFalse();
    expect('toolCalls' in message).toBeFalse();
  });

  it('tool entrega al modelo el contenido del resultado y lo conserva entero', () => {
    const result: ToolResult = {
      callId: 'c1',
      toolName: 'kodi_list_songs',
      content: '{"items":[]}',
      outcome: 'ok',
      truncated: false
    };

    const message = MessageFactory.tool(result);

    expect(message.role).toBe('tool');
    expect(message.content).toBe('{"items":[]}');
    expect(message.toolResult).toBe(result);
  });
});
