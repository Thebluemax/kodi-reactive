import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { AssistantError } from '../../domain/entities/assistant-error.entity';
import { ChatChunk, ChatRequest } from '../../domain/entities/chat.entity';
import { LlmModel } from '../../domain/entities/llm-model.entity';
import { MessageFactory } from '../../domain/entities/message.entity';
import { ToolInfo } from '../../domain/entities/tool-info.entity';
import { ToolResultFactory } from '../../domain/entities/tool-result.entity';
import { ASSISTANT_FETCH, OPENAI_SETTINGS, OpenAiSettings } from '../assistant-connection.tokens';
import {
  OpenAiChatRepository,
  ToolCallAssembler,
  toOpenAiMessage,
  toOpenAiTool
} from './openai-chat.repository';

const URL_OPENAI = 'http://lm.test:1234/v1';

// ── Utilidades de prueba ───────────────────────────────────────────────────

interface Call {
  url: string;
  method: string;
  headers: Record<string, string>;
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
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
      signal: init?.signal ?? undefined
    };
    calls.push(call);
    return handler(call);
  };
  return { fn: fn as typeof fetch, calls };
}

/** Respuesta SSE: cada evento es un `data:` (los objetos se serializan) y se corta donde se pida. */
function sse(events: (object | string)[], chunkSize = 0): Response {
  const text =
    events.map(event => `data: ${typeof event === 'string' ? event : JSON.stringify(event)}\n\n`).join('');
  const encoder = new TextEncoder();
  const bytes = encoder.encode(text);
  return new Response(
    new ReadableStream({
      start(controller) {
        const size = chunkSize || bytes.length;
        for (let i = 0; i < bytes.length; i += size) {
          controller.enqueue(bytes.slice(i, i + size));
        }
        controller.close();
      }
    }),
    { status: 200, headers: { 'Content-Type': 'text/event-stream' } }
  );
}

const delta = (d: object): object => ({ choices: [{ index: 0, delta: d }] });

const json = (body: object, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

async function collect(chunks: AsyncIterable<ChatChunk>): Promise<ChatChunk[]> {
  const out: ChatChunk[] = [];
  for await (const chunk of chunks) {
    out.push(chunk);
  }
  return out;
}

const MODEL: LlmModel = { name: 'llama-3.1-8b', capabilities: ['tools'] };

const TOOL: ToolInfo = {
  name: 'kodi_set_volume',
  description: 'Fija el volumen',
  inputSchema: { type: 'object', properties: { volume: { type: 'number' } }, required: ['volume'] }
};

function request(overrides: Partial<ChatRequest> = {}): ChatRequest {
  return {
    model: MODEL,
    messages: [MessageFactory.user('hola')],
    tools: [],
    contextLength: 8192,
    maxTokens: 2048,
    ...overrides
  };
}

function setup(
  fn: typeof fetch,
  settings: () => OpenAiSettings = () => ({ url: URL_OPENAI, apiKey: '' })
): OpenAiChatRepository {
  TestBed.configureTestingModule({
    providers: [
      provideZonelessChangeDetection(),
      OpenAiChatRepository,
      { provide: OPENAI_SETTINGS, useValue: settings },
      { provide: ASSISTANT_FETCH, useValue: fn }
    ]
  });
  return TestBed.inject(OpenAiChatRepository);
}

// ── Conversión (funciones puras) ───────────────────────────────────────────

describe('conversión dominio ↔ OpenAI', () => {
  it('un mensaje de usuario o de sistema lleva solo rol y contenido', () => {
    expect(toOpenAiMessage(MessageFactory.user('hola'))).toEqual({ role: 'user', content: 'hola' });
    expect(toOpenAiMessage(MessageFactory.system('reglas'))).toEqual({ role: 'system', content: 'reglas' });
  });

  it('un turno del asistente con tools lleva tool_calls con id y argumentos serializados', () => {
    const message = MessageFactory.assistant('', {
      toolCalls: [{ id: 'c1', name: 'kodi_set_volume', arguments: { volume: 30 } }]
    });

    expect(toOpenAiMessage(message)).toEqual({
      role: 'assistant',
      content: null,
      tool_calls: [
        { id: 'c1', type: 'function', function: { name: 'kodi_set_volume', arguments: '{"volume":30}' } }
      ]
    });
  });

  it('el resultado de una tool lleva el tool_call_id de la llamada a la que responde', () => {
    const call = { id: 'c1', name: 'kodi_stop', arguments: {} };
    const result = ToolResultFactory.executed(call, { content: 'detenido', isError: false });

    expect(toOpenAiMessage(MessageFactory.tool(result))).toEqual({
      role: 'tool',
      content: 'detenido',
      tool_call_id: 'c1'
    });
  });

  it('el razonamiento del asistente no se reenvía', () => {
    const message = MessageFactory.assistant('listo', { thinking: 'pienso…' });

    expect(toOpenAiMessage(message)).toEqual({ role: 'assistant', content: 'listo' });
  });

  it('una tool del dominio se entrega como function calling con su JSON Schema', () => {
    expect(toOpenAiTool(TOOL)).toEqual({
      type: 'function',
      function: { name: 'kodi_set_volume', description: 'Fija el volumen', parameters: TOOL.inputSchema }
    });
  });
});

describe('ToolCallAssembler', () => {
  it('junta los argumentos troceados de cada llamada por su index', () => {
    const assembler = new ToolCallAssembler();
    assembler.add([{ index: 0, function: { name: 'kodi_set_volume', arguments: '' } }]);
    assembler.add([{ index: 0, function: { arguments: '{"vol' } }]);
    assembler.add([{ index: 0, function: { arguments: 'ume":30}' } }]);
    assembler.add([{ index: 1, function: { name: 'kodi_stop', arguments: '{}' } }]);

    expect(assembler.complete()).toEqual([
      { name: 'kodi_set_volume', arguments: { volume: 30 } },
      { name: 'kodi_stop', arguments: {} }
    ]);
  });

  it('argumentos que no son JSON válido quedan como objeto vacío', () => {
    const assembler = new ToolCallAssembler();
    assembler.add([{ index: 0, function: { name: 'kodi_stop', arguments: '{"a":' } }]);

    expect(assembler.complete()).toEqual([{ name: 'kodi_stop', arguments: {} }]);
  });

  it('sin llamadas no hay nada que emitir', () => {
    expect(new ToolCallAssembler().complete()).toEqual([]);
  });
});

// ── chat() ─────────────────────────────────────────────────────────────────

describe('OpenAiChatRepository.chat', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('emite la respuesta fragmento a fragmento', async () => {
    const { fn } = recordingFetch(() =>
      sse([delta({ role: 'assistant', content: '' }), delta({ content: 'Ho' }), delta({ content: 'la' }), '[DONE]'])
    );

    const chunks = await collect(setup(fn).chat(request()));

    expect(chunks).toEqual([{ content: 'Ho' }, { content: 'la' }]);
  });

  it('aguanta eventos partidos en cualquier punto de la red', async () => {
    const { fn } = recordingFetch(() =>
      sse([delta({ content: 'Ho' }), delta({ content: 'la' }), '[DONE]'], 7)
    );

    const chunks = await collect(setup(fn).chat(request()));

    expect(chunks.map(c => c.content).join('')).toBe('Hola');
  });

  it('lee el razonamiento de reasoning_content y de reasoning', async () => {
    const { fn } = recordingFetch(() =>
      sse([delta({ reasoning_content: 'a' }), delta({ reasoning: 'b' }), delta({ content: 'c' }), '[DONE]'])
    );

    const chunks = await collect(setup(fn).chat(request()));

    expect(chunks).toEqual([{ thinking: 'a' }, { thinking: 'b' }, { content: 'c' }]);
  });

  it('emite las tool calls una vez, completas, al terminar el stream', async () => {
    const { fn } = recordingFetch(() =>
      sse([
        delta({ tool_calls: [{ index: 0, id: 'x', function: { name: 'kodi_set_volume', arguments: '' } }] }),
        delta({ tool_calls: [{ index: 0, function: { arguments: '{"volume"' } }] }),
        delta({ tool_calls: [{ index: 0, function: { arguments: ':30}' } }] }),
        { choices: [{ index: 0, delta: {}, finish_reason: 'tool_calls' }] },
        '[DONE]'
      ])
    );

    const chunks = await collect(setup(fn).chat(request({ tools: [TOOL] })));

    expect(chunks).toEqual([{ toolCalls: [{ name: 'kodi_set_volume', arguments: { volume: 30 } }] }]);
  });

  it('pide streaming a /chat/completions con modelo, historial, tools y max_tokens', async () => {
    const { fn, calls } = recordingFetch(() => sse(['[DONE]']));

    await collect(setup(fn).chat(request({ tools: [TOOL], maxTokens: 512 })));

    expect(calls[0].url).toBe(`${URL_OPENAI}/chat/completions`);
    expect(calls[0].method).toBe('POST');
    expect(calls[0].body).toEqual({
      model: 'llama-3.1-8b',
      messages: [{ role: 'user', content: 'hola' }],
      stream: true,
      max_tokens: 512,
      tools: [toOpenAiTool(TOOL)]
    });
  });

  it('sin tools no manda la clave tools ni opciones de Ollama', async () => {
    const { fn, calls } = recordingFetch(() => sse(['[DONE]']));

    await collect(setup(fn).chat(request()));

    expect('tools' in calls[0].body).toBeFalse();
    expect('options' in calls[0].body).toBeFalse();
    expect('think' in calls[0].body).toBeFalse();
  });

  it('con API key manda Authorization; sin ella, no', async () => {
    const withKey = recordingFetch(() => sse(['[DONE]']));
    await collect(setup(withKey.fn, () => ({ url: URL_OPENAI, apiKey: ' sk-1 ' })).chat(request()));

    expect(withKey.calls[0].headers['Authorization']).toBe('Bearer sk-1');

    TestBed.resetTestingModule();
    const without = recordingFetch(() => sse(['[DONE]']));
    await collect(setup(without.fn).chat(request()));

    expect('Authorization' in without.calls[0].headers).toBeFalse();
  });

  it('las cabeceras de navegador de Claude solo van a su API', async () => {
    const claude = recordingFetch(() => sse(['[DONE]']));
    const url = 'https://api.anthropic.com/v1';
    await collect(setup(claude.fn, () => ({ url, apiKey: 'sk-1' })).chat(request()));

    expect(claude.calls[0].headers['anthropic-dangerous-direct-browser-access']).toBe('true');
    expect(claude.calls[0].headers['anthropic-version']).toBe('2023-06-01');

    TestBed.resetTestingModule();
    const other = recordingFetch(() => sse(['[DONE]']));
    await collect(setup(other.fn).chat(request()));

    expect(Object.keys(other.calls[0].headers)).toEqual(['Content-Type']);
  });

  it('quita las barras finales de la URL base', async () => {
    const { fn, calls } = recordingFetch(() => sse(['[DONE]']));

    await collect(setup(fn, () => ({ url: `${URL_OPENAI}//`, apiKey: '' })).chat(request()));

    expect(calls[0].url).toBe(`${URL_OPENAI}/chat/completions`);
  });

  it('lee los ajustes en cada operación', async () => {
    let url = URL_OPENAI;
    const { fn, calls } = recordingFetch(() => sse(['[DONE]']));
    const repo = setup(fn, () => ({ url, apiKey: '' }));

    await collect(repo.chat(request()));
    url = 'http://otro.test/v1';
    await collect(repo.chat(request()));

    expect(calls.map(c => c.url)).toEqual([
      `${URL_OPENAI}/chat/completions`,
      'http://otro.test/v1/chat/completions'
    ]);
  });

  it('cancelar con la signal corta la lectura sin error', async () => {
    const controller = new AbortController();
    // Como un `fetch` real: abortar la signal rompe el cuerpo de la respuesta.
    const { fn } = recordingFetch(
      call =>
        new Response(
          new ReadableStream({
            start(c) {
              c.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(delta({ content: 'Ho' }))}\n\n`));
              call.signal?.addEventListener('abort', () =>
                c.error(new DOMException('Aborted', 'AbortError'))
              );
            }
          }),
          { status: 200 }
        )
    );

    const out: ChatChunk[] = [];
    for await (const chunk of setup(fn).chat(request(), controller.signal)) {
      out.push(chunk);
      controller.abort();
    }

    expect(out).toEqual([{ content: 'Ho' }]);
  });

  it('una signal ya cancelada no hace ninguna petición', async () => {
    const { fn, calls } = recordingFetch(() => sse(['[DONE]']));
    const controller = new AbortController();
    controller.abort();

    const chunks = await collect(setup(fn).chat(request(), controller.signal));

    expect(chunks).toEqual([]);
    expect(calls).toEqual([]);
  });

  describe('errores', () => {
    async function failure(handler: () => Response | Promise<Response>): Promise<AssistantError> {
      const { fn } = recordingFetch(handler);
      try {
        await collect(setup(fn).chat(request()));
      } catch (error) {
        return error as AssistantError;
      }
      throw new Error('no falló');
    }

    beforeEach(() => TestBed.resetTestingModule());

    it('un fallo de red es «inaccesible» y nombra la URL', async () => {
      const error = await failure(() => {
        throw new TypeError('Failed to fetch');
      });

      expect(error.kind).toBe('openai-unreachable');
      expect(error.message).toContain(URL_OPENAI);
      expect(error.message).toContain('CORS');
    });

    it('401 es API key inválida, con el mensaje del servidor', async () => {
      const error = await failure(() => json({ error: { message: 'Incorrect API key' } }, 401));

      expect(error.kind).toBe('openai-unauthorized');
      expect(error.message).toContain('Incorrect API key');
    });

    it('404 sugiere comprobar la URL base y el modelo', async () => {
      const error = await failure(() => json({ error: { message: 'model not found' } }, 404));

      expect(error.kind).toBe('openai-error');
      expect(error.message).toContain('URL base');
      expect(error.message).toContain('modelo');
    });

    it('429 habla del límite de peticiones o la cuota', async () => {
      const error = await failure(() => json({ error: { message: 'slow down' } }, 429));

      expect(error.kind).toBe('openai-error');
      expect(error.message).toContain('límite de peticiones');
    });

    it('un 500 con cuerpo que no es JSON usa el texto', async () => {
      const error = await failure(() => new Response('upstream roto', { status: 500 }));

      expect(error.kind).toBe('openai-error');
      expect(error.message).toContain('HTTP 500');
      expect(error.message).toContain('upstream roto');
    });

    it('sin URL configurada no intenta conectar', async () => {
      const { fn, calls } = recordingFetch(() => sse(['[DONE]']));

      await expectAsync(
        collect(setup(fn, () => ({ url: '  ', apiKey: '' })).chat(request()))
      ).toBeRejectedWithError(/No hay URL/);

      expect(calls).toEqual([]);
    });

    it('una URL sin esquema se rechaza con un ejemplo', async () => {
      const { fn, calls } = recordingFetch(() => sse(['[DONE]']));

      await expectAsync(
        collect(setup(fn, () => ({ url: '192.168.1.10:1234/v1', apiKey: '' })).chat(request()))
      ).toBeRejectedWithError(/http:\/\/ o https:\/\//);

      expect(calls).toEqual([]);
    });
  });
});

// ── listModels() ───────────────────────────────────────────────────────────

describe('OpenAiChatRepository.listModels', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('lista los ids de /models, ordenados y dados por capaces de tools', async () => {
    const { fn, calls } = recordingFetch(() =>
      json({ object: 'list', data: [{ id: 'zeta' }, { id: 'alfa' }, { object: 'model' }] })
    );

    const models = await setup(fn).listModels();

    expect(calls[0].url).toBe(`${URL_OPENAI}/models`);
    expect(models).toEqual([
      { name: 'alfa', capabilities: ['tools'] },
      { name: 'zeta', capabilities: ['tools'] }
    ]);
  });

  it('manda la API key también al listar', async () => {
    const { fn, calls } = recordingFetch(() => json({ data: [] }));

    await setup(fn, () => ({ url: URL_OPENAI, apiKey: 'sk-1' })).listModels();

    expect(calls[0].headers['Authorization']).toBe('Bearer sk-1');
  });

  it('un servidor sin /models rechaza con un AssistantError', async () => {
    const { fn } = recordingFetch(() => json({ error: { message: 'no existe' } }, 404));

    await expectAsync(setup(fn).listModels()).toBeRejectedWithError(AssistantError);
  });
});
