import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { AssistantError } from '../../domain/entities/assistant-error.entity';
import { ChatChunk, ChatRequest } from '../../domain/entities/chat.entity';
import { LlmModel } from '../../domain/entities/llm-model.entity';
import { Message, MessageFactory } from '../../domain/entities/message.entity';
import { ToolInfo } from '../../domain/entities/tool-info.entity';
import { ToolResultFactory } from '../../domain/entities/tool-result.entity';
import { ASSISTANT_FETCH, OLLAMA_SETTINGS } from '../assistant-connection.tokens';
import {
  OllamaChatRepository,
  toChunk,
  toOllamaMessage,
  toOllamaMessages,
  toOllamaTool
} from './ollama-chat.repository';

const URL_OLLAMA = 'http://ollama.test:11434';

// ── Utilidades de prueba ───────────────────────────────────────────────────

interface Call {
  url: string;
  method: string;
  body: any;
  signal?: AbortSignal;
}

function recordingFetch(handler: (call: Call) => Response | Promise<Response>): {
  fn: typeof fetch;
  calls: Call[];
} {
  const calls: Call[] = [];
  const fn = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const call: Call = {
      url: String(input),
      method: init?.method ?? 'GET',
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
      signal: init?.signal ?? undefined
    };
    calls.push(call);
    return handler(call);
  };
  return { fn: fn as typeof fetch, calls };
}

/** Respuesta en streaming de Ollama: una línea JSON por fragmento. */
function ndjson(lines: object[]): Response {
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream({
      start(controller) {
        for (const line of lines) {
          controller.enqueue(encoder.encode(JSON.stringify(line) + '\n'));
        }
        controller.close();
      }
    }),
    { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } }
  );
}

const part = (message: object, done = false): object => ({
  model: 'qwen3:8b',
  created_at: '2026-01-01T00:00:00Z',
  message: { role: 'assistant', content: '', ...message },
  done
});

const json = (body: object, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });

async function collect(chunks: AsyncIterable<ChatChunk>): Promise<ChatChunk[]> {
  const out: ChatChunk[] = [];
  for await (const chunk of chunks) {
    out.push(chunk);
  }
  return out;
}

const THINKING_MODEL: LlmModel = { name: 'qwen3:8b', capabilities: ['completion', 'tools', 'thinking'] };
const PLAIN_MODEL: LlmModel = { name: 'qwen2.5-coder:7b', capabilities: ['completion', 'tools'] };

const TOOL: ToolInfo = {
  name: 'kodi_set_volume',
  description: 'Fija el volumen',
  inputSchema: { type: 'object', properties: { volume: { type: 'number' } }, required: ['volume'] }
};

function request(overrides: Partial<ChatRequest> = {}): ChatRequest {
  return {
    model: THINKING_MODEL,
    messages: [MessageFactory.user('hola')],
    tools: [],
    contextLength: 8192,
    maxTokens: 2048,
    ...overrides
  };
}

function setup(
  fn: typeof fetch,
  settings: () => { url: string } = () => ({ url: URL_OLLAMA })
): OllamaChatRepository {
  TestBed.configureTestingModule({
    providers: [
      provideZonelessChangeDetection(),
      OllamaChatRepository,
      { provide: OLLAMA_SETTINGS, useValue: settings },
      { provide: ASSISTANT_FETCH, useValue: fn }
    ]
  });
  return TestBed.inject(OllamaChatRepository);
}

// ── Conversión (funciones puras) ───────────────────────────────────────────

describe('conversión dominio ↔ Ollama', () => {
  it('un mensaje de usuario o de sistema lleva solo rol y contenido', () => {
    expect(toOllamaMessage(MessageFactory.user('hola'))).toEqual({ role: 'user', content: 'hola' });
    expect(toOllamaMessage(MessageFactory.system('reglas'))).toEqual({ role: 'system', content: 'reglas' });
  });

  it('un mensaje de tool lleva tool_name con la tool a la que responde', () => {
    const call = { id: 'c1', name: 'kodi_stop', arguments: {} };
    const result = ToolResultFactory.executed(call, { content: 'detenido', isError: false });

    expect(toOllamaMessage(MessageFactory.tool(result))).toEqual({
      role: 'tool',
      content: 'detenido',
      tool_name: 'kodi_stop'
    });
  });

  it('un turno del asistente con tools lleva tool_calls y su razonamiento', () => {
    const message: Message = MessageFactory.assistant('', {
      thinking: 'voy a bajar el volumen',
      toolCalls: [{ id: 'c1', name: 'kodi_set_volume', arguments: { volume: 20 } }]
    });

    expect(toOllamaMessage(message)).toEqual({
      role: 'assistant',
      content: '',
      thinking: 'voy a bajar el volumen',
      tool_calls: [{ function: { name: 'kodi_set_volume', arguments: { volume: 20 } } }]
    });
  });

  it('una respuesta normal NO reenvía su razonamiento (solo gastaría contexto)', () => {
    const message = MessageFactory.assistant('Listo.', { thinking: 'razonamiento largo' });

    expect(toOllamaMessage(message)).toEqual({ role: 'assistant', content: 'Listo.' });
  });

  it('el razonamiento de los turnos anteriores no se reenvía, el del turno en curso sí', () => {
    const call = { id: 'c1', name: 'kodi_stop', arguments: {} };
    const old = MessageFactory.assistant('', { thinking: 'razonamiento viejo', toolCalls: [call] });
    const current = MessageFactory.assistant('', { thinking: 'razonamiento actual', toolCalls: [call] });

    const mapped = toOllamaMessages([
      MessageFactory.user('antes'),
      old,
      MessageFactory.user('ahora'),
      current
    ]);

    expect(mapped[1].thinking).toBeUndefined();
    expect(mapped[1].tool_calls?.length).toBe(1);
    expect(mapped[3].thinking).toBe('razonamiento actual');
  });

  it('una tool se entrega con su JSON Schema tal cual', () => {
    expect(toOllamaTool(TOOL)).toEqual({
      type: 'function',
      function: { name: 'kodi_set_volume', description: 'Fija el volumen', parameters: TOOL.inputSchema }
    });
  });

  it('un fragmento vacío no produce nada', () => {
    expect(toChunk(part({}) as never)).toBeNull();
  });

  it('un fragmento conserva solo lo que trae', () => {
    expect(toChunk(part({ content: 'Ho' }) as never)).toEqual({ content: 'Ho' });
    expect(toChunk(part({ thinking: 'pienso' }) as never)).toEqual({ thinking: 'pienso' });
  });
});

// ── chat ───────────────────────────────────────────────────────────────────

describe('OllamaChatRepository.chat', () => {
  it('reparte contenido, razonamiento y tools en el orden en que llegan', async () => {
    const { fn } = recordingFetch(() =>
      ndjson([
        part({ thinking: 'pienso' }),
        part({ content: 'Ho' }),
        part({ content: 'la' }),
        part({ tool_calls: [{ function: { name: 'kodi_stop', arguments: {} } }] }),
        part({}, true)
      ])
    );

    const chunks = await collect(setup(fn).chat(request()));

    expect(chunks).toEqual([
      { thinking: 'pienso' },
      { content: 'Ho' },
      { content: 'la' },
      { toolCalls: [{ name: 'kodi_stop', arguments: {} }] }
    ]);
  });

  it('la petición lleva modelo, mensajes, tools, streaming y la ventana de contexto', async () => {
    const { fn, calls } = recordingFetch(() => ndjson([part({}, true)]));

    await collect(
      setup(fn).chat(request({ tools: [TOOL], messages: [MessageFactory.system('reglas'), MessageFactory.user('hola')] }))
    );

    expect(calls.length).toBe(1);
    expect(calls[0].url).toBe(`${URL_OLLAMA}/api/chat`);
    expect(calls[0].method).toBe('POST');
    expect(calls[0].body.model).toBe('qwen3:8b');
    expect(calls[0].body.stream).toBeTrue();
    expect(calls[0].body.options.num_ctx).toBe(8192);
    expect(calls[0].body.options.num_predict).toBe(2048);
    expect(calls[0].body.options.temperature).toBe(0.2);
    expect(calls[0].body.messages).toEqual([
      { role: 'system', content: 'reglas' },
      { role: 'user', content: 'hola' }
    ]);

    expect(calls[0].body.tools[0].function.name).toBe('kodi_set_volume');
    expect(calls[0].body.tools[0].function.parameters).toEqual(TOOL.inputSchema);
  });

  it('desactiva el razonamiento solo en un modelo que lo declara', async () => {
    const { fn, calls } = recordingFetch(() => ndjson([part({}, true)]));
    const repository = setup(fn);

    await collect(repository.chat(request({ model: THINKING_MODEL })));
    await collect(repository.chat(request({ model: PLAIN_MODEL })));

    expect(calls[0].body.think).toBeFalse();
    expect('think' in calls[1].body).toBeFalse();
  });

  it('cancelar corta la lectura SIN error y aborta la petición', async () => {
    const controller = new AbortController();
    let requestSignal: AbortSignal | undefined;
    const { fn } = recordingFetch(call => {
      requestSignal = call.signal;
      const encoder = new TextEncoder();
      return new Response(
        new ReadableStream({
          start(stream) {
            stream.enqueue(encoder.encode(JSON.stringify(part({ content: 'Ho' })) + '\n'));
            // El resto no llega nunca: la lectura queda a la espera hasta que se aborta.
            call.signal?.addEventListener('abort', () =>
              stream.error(new DOMException('abortado', 'AbortError'))
            );
          }
        }),
        { status: 200 }
      );
    });

    const received: ChatChunk[] = [];
    for await (const chunk of setup(fn).chat(request(), controller.signal)) {
      received.push(chunk);
      controller.abort();
    }

    expect(received).toEqual([{ content: 'Ho' }]);
    expect(requestSignal?.aborted).toBeTrue();
  });

  it('con la señal ya cancelada no hace ninguna petición', async () => {
    const { fn, calls } = recordingFetch(() => ndjson([part({}, true)]));
    const controller = new AbortController();
    controller.abort();

    const chunks = await collect(setup(fn).chat(request(), controller.signal));

    expect(chunks).toEqual([]);
    expect(calls.length).toBe(0);
  });

  it('un error HTTP se clasifica como «ollama-error» con su estado', async () => {
    const { fn } = recordingFetch(() => json({ error: 'model not found' }, 404));

    await expectAsync(collect(setup(fn).chat(request()))).toBeRejectedWith(
      jasmine.objectContaining({ kind: 'ollama-error', message: jasmine.stringMatching(/404/) })
    );
  });

  it('un fallo de red se clasifica como «ollama-unreachable» (y no se filtra el TypeError)', async () => {
    const { fn } = recordingFetch(() => Promise.reject(new TypeError('Failed to fetch')));

    let caught: unknown;
    try {
      await collect(setup(fn).chat(request()));
    } catch (error) {
      caught = error;
    }

    expect(caught instanceof AssistantError).toBeTrue();
    expect((caught as AssistantError).kind).toBe('ollama-unreachable');
  });

  it('sin URL configurada se niega, sin tocar la red (la librería caería en 127.0.0.1)', async () => {
    const { fn, calls } = recordingFetch(() => ndjson([part({}, true)]));

    await expectAsync(collect(setup(fn, () => ({ url: '   ' })).chat(request()))).toBeRejectedWith(
      jasmine.objectContaining({ kind: 'ollama-error', message: jasmine.stringMatching(/No hay URL/) })
    );

    expect(calls.length).toBe(0);
  });

  it('una URL inválida se explica en lugar de dar un error críptico, sin tocar la red', async () => {
    const { fn, calls } = recordingFetch(() => ndjson([part({}, true)]));

    await expectAsync(collect(setup(fn, () => ({ url: 'esto no es una url' })).chat(request()))).toBeRejectedWith(
      jasmine.objectContaining({ kind: 'ollama-error', message: jasmine.stringMatching(/no es válida/) })
    );

    expect(calls.length).toBe(0);
  });

  it('una URL sin esquema (el despiste más probable) dice cómo escribirla', async () => {
    const { fn, calls } = recordingFetch(() => ndjson([part({}, true)]));

    await expectAsync(collect(setup(fn, () => ({ url: '192.168.1.10:11434' })).chat(request()))).toBeRejectedWith(
      jasmine.objectContaining({ message: jasmine.stringMatching(/http:\/\/192\.168\.1\.10:11434/) })
    );

    expect(calls.length).toBe(0);
  });

  it('otro esquema distinto de http(s) tampoco vale', async () => {
    const { fn } = recordingFetch(() => ndjson([part({}, true)]));

    await expectAsync(collect(setup(fn, () => ({ url: 'ftp://ollama.test' })).chat(request()))).toBeRejectedWith(
      jasmine.objectContaining({ kind: 'ollama-error' })
    );
  });

  it('también se valida al listar modelos', async () => {
    const { fn, calls } = recordingFetch(() => json({ models: [] }));

    await expectAsync(setup(fn, () => ({ url: 'nada' })).listModels()).toBeRejectedWith(
      jasmine.objectContaining({ kind: 'ollama-error' })
    );

    expect(calls.length).toBe(0);
  });

  it('usa la URL de los ajustes EN CADA operación, sin recrear el repositorio', async () => {
    let url = 'http://uno.test:11434';
    const { fn, calls } = recordingFetch(() => ndjson([part({}, true)]));
    const repository = setup(fn, () => ({ url }));

    await collect(repository.chat(request()));
    url = 'http://dos.test:11434';
    await collect(repository.chat(request()));

    expect(calls.map(c => c.url)).toEqual([
      'http://uno.test:11434/api/chat',
      'http://dos.test:11434/api/chat'
    ]);
  });
});

// ── listModels ─────────────────────────────────────────────────────────────

describe('OllamaChatRepository.listModels', () => {
  const tags = { models: [{ name: 'qwen3:8b' }, { name: 'a-modelo:1b' }] };

  it('lista los modelos con las capacidades de su ficha, ordenados por nombre', async () => {
    const { fn, calls } = recordingFetch(call =>
      call.url.endsWith('/api/tags')
        ? json(tags)
        : json({ capabilities: call.body.model === 'qwen3:8b' ? ['completion', 'tools', 'thinking'] : ['completion'] })
    );

    const models = await setup(fn).listModels();

    expect(models).toEqual([
      { name: 'a-modelo:1b', capabilities: ['completion'] },
      { name: 'qwen3:8b', capabilities: ['completion', 'tools', 'thinking'] }
    ]);

    expect(calls[0].url).toBe(`${URL_OLLAMA}/api/tags`);
    expect(calls.filter(c => c.url.endsWith('/api/show')).map(c => c.body.model).sort()).toEqual([
      'a-modelo:1b',
      'qwen3:8b'
    ]);
  });

  it('un modelo cuya ficha falla sale sin capacidades, sin tumbar la lista', async () => {
    const { fn } = recordingFetch(call =>
      call.url.endsWith('/api/tags')
        ? json(tags)
        : call.body.model === 'qwen3:8b'
          ? json({ capabilities: ['tools'] })
          : json({ error: 'boom' }, 500)
    );

    const models = await setup(fn).listModels();

    expect(models).toEqual([
      { name: 'a-modelo:1b', capabilities: [] },
      { name: 'qwen3:8b', capabilities: ['tools'] }
    ]);
  });

  it('una ficha sin campo de capacidades (Ollama antiguo) se trata como sin capacidades', async () => {
    const { fn } = recordingFetch(call => (call.url.endsWith('/api/tags') ? json({ models: [{ name: 'viejo:1b' }] }) : json({})));

    expect(await setup(fn).listModels()).toEqual([{ name: 'viejo:1b', capabilities: [] }]);
  });

  it('si Ollama no responde, se clasifica como «ollama-unreachable»', async () => {
    const { fn } = recordingFetch(() => Promise.reject(new TypeError('Failed to fetch')));

    await expectAsync(setup(fn).listModels()).toBeRejectedWith(
      jasmine.objectContaining({ kind: 'ollama-unreachable' })
    );
  });
});
