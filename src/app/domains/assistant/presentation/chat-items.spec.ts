import { MessageFactory } from '../domain/entities/message.entity';
import { ToolCall, ToolResultFactory } from '../domain/entities/tool-result.entity';
import { toChatItems } from './chat-items';

const idle = { pendingCallId: null, generating: false };

function call(id: string, name = 'kodi_play_pause', args: Record<string, unknown> = {}): ToolCall {
  return { id, name, arguments: args };
}

describe('toChatItems', () => {
  it('una conversación vacía no produce nada', () => {
    expect(toChatItems([], idle)).toEqual([]);
  });

  it('muestra el usuario y la respuesta, y oculta el prompt de sistema', () => {
    const items = toChatItems(
      [MessageFactory.system('instrucciones'), MessageFactory.user('hola'), MessageFactory.assistant('buenas')],
      idle
    );

    expect(items.map(i => i.kind)).toEqual(['user', 'assistant']);
    expect(items[1]).toEqual(jasmine.objectContaining({ text: 'buenas', thinking: '', streaming: false }));
  });

  it('conserva el razonamiento separado de la respuesta', () => {
    const [item] = toChatItems([MessageFactory.assistant('Listo', { thinking: 'Pienso…' })], idle);

    expect(item).toEqual(jasmine.objectContaining({ kind: 'assistant', text: 'Listo', thinking: 'Pienso…' }));
  });

  it('solo la última respuesta, y solo mientras se genera, está en streaming', () => {
    const messages = [MessageFactory.assistant('a'), MessageFactory.user('b'), MessageFactory.assistant('c')];

    const generating = toChatItems(messages, { ...idle, generating: true });
    const done = toChatItems(messages, idle);

    expect(generating.map(i => i.kind === 'assistant' && i.streaming)).toEqual([false, false, true]);
    expect(done.some(i => i.kind === 'assistant' && i.streaming)).toBeFalse();
  });

  it('empareja cada llamada con su resultado, con su nombre y argumentos', () => {
    const first = call('c1', 'kodi_list_artists', { name: 'Spinetta' });
    const second = call('c2', 'kodi_list_songs', { artistid: 7 });
    const result1 = ToolResultFactory.executed(first, { content: '{"artistid":7}', isError: false });
    const result2 = ToolResultFactory.executed(second, { content: 'sin canciones', isError: true });

    const items = toChatItems(
      [
        MessageFactory.user('música'),
        MessageFactory.assistant('', { toolCalls: [first, second] }),
        MessageFactory.tool(result1),
        MessageFactory.tool(result2),
        MessageFactory.assistant('No hay canciones.')
      ],
      idle
    );

    expect(items.map(i => i.kind)).toEqual(['user', 'tool', 'tool', 'assistant']);
    const [, tool1, tool2] = items;

    expect(tool1).toEqual(jasmine.objectContaining({ key: 'c1', call: first, result: result1 }));
    expect(tool2).toEqual(jasmine.objectContaining({ key: 'c2', call: second, result: result2 }));
  });

  it('una respuesta que solo pide tools no deja una burbuja vacía', () => {
    const items = toChatItems([MessageFactory.assistant('', { toolCalls: [call('c1')] })], idle);

    expect(items.map(i => i.kind)).toEqual(['tool']);
  });

  it('una llamada sin resultado sigue en curso', () => {
    const [item] = toChatItems([MessageFactory.assistant('', { toolCalls: [call('c1')] })], idle);

    expect(item).toEqual(jasmine.objectContaining({ kind: 'tool', result: null, awaitingApproval: false }));
  });

  it('marca la llamada que espera confirmación', () => {
    const items = toChatItems(
      [MessageFactory.assistant('', { toolCalls: [call('c1'), call('c2')] })],
      { pendingCallId: 'c2', generating: false }
    );

    expect(items.map(i => i.kind === 'tool' && i.awaitingApproval)).toEqual([false, true]);
  });

  it('mientras se genera, una respuesta recién abierta sin texto aún se muestra como streaming', () => {
    const items = toChatItems([MessageFactory.user('hola'), MessageFactory.assistant('')], {
      pendingCallId: null,
      generating: true
    });

    expect(items.map(i => i.kind)).toEqual(['user', 'assistant']);
  });
});
