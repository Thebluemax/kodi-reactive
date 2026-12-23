import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { AssistantError } from '../../domain/entities/assistant-error.entity';
import { LlmModel } from '../../domain/entities/llm-model.entity';
import { Message, MessageFactory } from '../../domain/entities/message.entity';
import { ToolCall } from '../../domain/entities/tool-result.entity';
import { LlmRepository } from '../../domain/repositories/llm.repository';
import { ToolsRepository } from '../../domain/repositories/tools.repository';
import { MAX_RESULT_CHARS, MAX_TOOL_ROUNDS } from '../../domain/rules/assistant-limits';
import { TRUNCATION_MARKER } from '../../domain/rules/result-limit';
import { systemPromptFor } from '../../domain/rules/system-prompt';
import { DEFAULT_ACTIVE_GROUPS, ToolGroupId } from '../../domain/rules/tool-groups';
import {
  FakeLlmRepository,
  FakeToolsRepository,
  TOOLS_MODEL,
  askTools,
  deferred,
  say
} from '../testing/fake-repositories';
import { EMPTY_REPLY_MESSAGE,
  ROUND_LIMIT_MESSAGE,
  SendMessageUseCase,
  TurnHooks,
  TurnResult
} from './send-message.use-case';

const ALL_TOOLS = [
  'kodi_play_pause',
  'kodi_list_artists',
  'kodi_list_songs',
  'kodi_play_songs',
  'kodi_playlist_clear',
  'kodi_favourite_current',
  'kodi_clean_audio_library',
  'listenbrainz_delete_playlist',
  'herramienta_nueva'
];

describe('SendMessageUseCase', () => {
  let llm: FakeLlmRepository;
  let tools: FakeToolsRepository;
  let useCase: SendMessageUseCase;
  let snapshots: (readonly Message[])[];
  let approvals: ToolCall[];
  let approvalAnswer: boolean | Promise<boolean>;

  const hooks: TurnHooks = {
    onMessages: messages => snapshots.push(messages),
    requestApproval: async call => {
      approvals.push(call);
      return approvalAnswer;
    }
  };

  beforeEach(() => {
    llm = new FakeLlmRepository();
    tools = new FakeToolsRepository(ALL_TOOLS);
    snapshots = [];
    approvals = [];
    approvalAnswer = true;

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        SendMessageUseCase,
        { provide: LlmRepository, useValue: llm },
        { provide: ToolsRepository, useValue: tools }
      ]
    });
    useCase = TestBed.inject(SendMessageUseCase);
  });

  function run(
    text = 'hola',
    options: {
      model?: LlmModel;
      groups?: readonly ToolGroupId[];
      history?: readonly Message[];
      signal?: AbortSignal;
    } = {}
  ): Promise<TurnResult> {
    return useCase.execute(
      {
        model: options.model ?? TOOLS_MODEL,
        history: [...(options.history ?? []), MessageFactory.user(text)],
        tools: tools.tools,
        activeGroups: options.groups ?? DEFAULT_ACTIVE_GROUPS
      },
      hooks,
      options.signal
    );
  }

  const roles = (result: TurnResult): string[] => result.messages.map(m => m.role);
  const callsOf = (result: TurnResult): ToolCall[] =>
    result.messages.reduce<ToolCall[]>((all, m) => all.concat(m.toolCalls ?? []), []);

  // ── Conversar ──────────────────────────────────────────────────────────

  describe('respuesta en streaming', () => {
    it('la respuesta se va construyendo con cada fragmento y termina en un mensaje', async () => {
      llm.script(say('Ho', 'la', ', ¿qué tal?'));

      const result = await run('buenas');

      expect(snapshots.map(s => s[s.length - 1].content)).toContain('Hola');
      expect(roles(result)).toEqual(['user', 'assistant']);
      expect(result.messages[1].content).toBe('Hola, ¿qué tal?');
      expect(result.error).toBeUndefined();
    });

    it('el razonamiento queda aparte de la respuesta', async () => {
      llm.script([{ thinking: 'Pienso ' }, { thinking: 'algo' }, { content: 'Listo' }]);

      const reply = (await run()).messages[1];

      expect(reply.thinking).toBe('Pienso algo');
      expect(reply.content).toBe('Listo');
    });

    it('envía el prompt de sistema y el historial, con el contexto fijado', async () => {
      llm.script(say('ok'));

      await run('segundo', { history: [MessageFactory.user('primero'), MessageFactory.assistant('r1')] });

      const request = llm.requests[0];

      const prompt = systemPromptFor(new Date());

      expect(request.messages[0]).toEqual(MessageFactory.system(prompt));
      expect(request.messages.map(m => m.content)).toEqual([prompt, 'primero', 'r1', 'segundo']);
      expect(request.contextLength).toBeGreaterThan(0);
      expect(request.maxTokens).toBeGreaterThan(0);
    });
  });

  describe('interrumpir la generación', () => {
    it('conserva lo ya recibido y devuelve el control', async () => {
      const controller = new AbortController();
      const firstChunkSent = deferred();
      llm.script(async function* (_request, signal) {
        yield { content: 'Empiezo' };
        firstChunkSent.resolve();
        await new Promise<void>(resolve => signal?.addEventListener('abort', () => resolve()));
      });

      const turn = run('largo', { signal: controller.signal });
      await firstChunkSent.promise;
      controller.abort();
      const result = await turn;

      expect(roles(result)).toEqual(['user', 'assistant']);
      expect(result.messages[1].content).toBe('Empiezo');
      expect(result.error).toBeUndefined();
    });

    it('una respuesta vacía del modelo se dice en el chat', async () => {
      llm.script([{ thinking: 'pensando sin parar' }]);

      const result = await run('pon madonna');

      expect(result.messages[result.messages.length - 1].content).toBe(EMPTY_REPLY_MESSAGE);
    });

    it('si se interrumpe antes de recibir nada, no añade una respuesta vacía', async () => {
      const controller = new AbortController();
      llm.script(async function* (_request, signal) {
        await new Promise<void>(resolve => signal?.addEventListener('abort', () => resolve()));
      });

      const turn = run('largo', { signal: controller.signal });
      controller.abort();

      expect(roles(await turn)).toEqual(['user']);
    });

    it('al interrumpir descarta las tools que el modelo pedía, para no dejar llamadas sin respuesta', async () => {
      const controller = new AbortController();
      llm.script(async function* () {
        yield { content: 'Voy a ello', toolCalls: [{ name: 'kodi_play_pause', arguments: {} }] };
        controller.abort();
      });

      const result = await run('pausa', { signal: controller.signal });

      expect(tools.calls).toEqual([]);
      expect(result.messages[1].toolCalls).toBeUndefined();
    });
  });

  // ── Tools ──────────────────────────────────────────────────────────────

  describe('usar las tools', () => {
    it('el modelo pide una tool: se ejecuta, se muestra y se le devuelve el resultado', async () => {
      tools.on('kodi_play_pause', () => ({ content: 'pausado', isError: false }));
      llm.script(askTools({ name: 'kodi_play_pause' }), say('Hecho, en pausa.'));

      const result = await run('pausa');

      expect(tools.calls).toEqual([{ name: 'kodi_play_pause', args: {} }]);
      expect(roles(result)).toEqual(['user', 'assistant', 'tool', 'assistant']);
      expect(result.messages[1].toolCalls?.[0].name).toBe('kodi_play_pause');
      expect(result.messages[2].toolResult?.outcome).toBe('ok');
      expect(result.messages[2].content).toBe('pausado');
      expect(llm.requests[1].messages.map(m => m.role)).toContain('tool');
      expect(result.messages[3].content).toBe('Hecho, en pausa.');
    });

    it('varias tools en cadena: cada una en orden con los argumentos del modelo', async () => {
      tools
        .on('kodi_list_artists', () => ({ content: '{"artistid":7}', isError: false }))
        .on('kodi_list_songs', () => ({ content: '{"songid":[1,2]}', isError: false }));
      llm.script(
        askTools({ name: 'kodi_list_artists', arguments: { name: 'Spinetta' } }),
        askTools({ name: 'kodi_list_songs', arguments: { artistid: 7 } }),
        askTools({ name: 'kodi_play_songs', arguments: { songids: [1, 2] } }),
        say('Sonando.')
      );

      const result = await run('pon música de Spinetta');

      expect(tools.calls.map(c => c.name)).toEqual([
        'kodi_list_artists',
        'kodi_list_songs',
        'kodi_play_songs'
      ]);

      expect(tools.calls[1].args).toEqual({ artistid: 7 });
      expect(roles(result)).toEqual([
        'user', 'assistant', 'tool', 'assistant', 'tool', 'assistant', 'tool', 'assistant'
      ]);

      expect(llm.requests.length).toBe(4);
    });

    it('varias tools pedidas a la vez se ejecutan en orden y cada resultado vuelve al modelo', async () => {
      llm.script(
        askTools({ name: 'kodi_list_artists' }, { name: 'kodi_list_songs' }),
        say('ok')
      );

      const result = await run();

      expect(tools.calls.map(c => c.name)).toEqual(['kodi_list_artists', 'kodi_list_songs']);
      expect(roles(result)).toEqual(['user', 'assistant', 'tool', 'tool', 'assistant']);
      expect(result.messages[2].toolResult?.callId).toBe(result.messages[1].toolCalls?.[0].id);
      expect(result.messages[3].toolResult?.callId).toBe(result.messages[1].toolCalls?.[1].id);
    });

    it('una tool que devuelve un error se entrega al modelo y la conversación continúa', async () => {
      tools.on('kodi_list_songs', () => ({ content: 'artistid no existe', isError: true }));
      llm.script(askTools({ name: 'kodi_list_songs' }), say('No he podido.'));

      const result = await run();

      expect(result.messages[2].toolResult?.outcome).toBe('error');
      expect(result.messages[2].content).toBe('artistid no existe');
      expect(result.messages[3].content).toBe('No he podido.');
      expect(result.error).toBeUndefined();
    });
  });

  describe('selección de tools por grupos', () => {
    it('por defecto solo se ofrecen reproducción, biblioteca y cola', async () => {
      llm.script(say('ok'));

      await run();

      const offered = llm.requests[0].tools.map(t => t.name);

      expect(offered).toContain('kodi_play_pause');
      expect(offered).toContain('kodi_list_artists');
      expect(offered).toContain('kodi_play_songs');
      expect(offered).not.toContain('kodi_clean_audio_library');
      expect(offered).not.toContain('listenbrainz_delete_playlist');
      expect(offered).not.toContain('herramienta_nueva');
    });

    it('al activar un grupo se ofrecen también sus tools', async () => {
      llm.script(say('ok'));

      await run('hola', { groups: [...DEFAULT_ACTIVE_GROUPS, 'kodi-favourites'] });

      expect(llm.requests[0].tools.map(t => t.name)).toContain('kodi_favourite_current');
    });

    it('una tool sin grupo conocido no se ofrece por defecto', async () => {
      llm.script(say('ok'));

      await run();

      expect(llm.requests[0].tools.map(t => t.name)).not.toContain('herramienta_nueva');
    });

    it('si el usuario activa «Otras», la tool desconocida pide confirmación antes de ejecutarse', async () => {
      llm.script(askTools({ name: 'herramienta_nueva' }), say('ok'));

      await run('hola', { groups: [...DEFAULT_ACTIVE_GROUPS, 'other'] });

      expect(approvals.map(c => c.name)).toEqual(['herramienta_nueva']);
      expect(tools.calls.map(c => c.name)).toEqual(['herramienta_nueva']);
    });

    it('el modelo pide una tool de un grupo desactivado: no se ejecuta y se le dice que no está disponible', async () => {
      llm.script(askTools({ name: 'kodi_clean_audio_library' }), say('Entendido.'));

      const result = await run();

      expect(tools.calls).toEqual([]);
      expect(approvals).toEqual([]);
      expect(result.messages[2].toolResult?.outcome).toBe('unavailable');
      expect(result.messages[2].content).toContain('no está disponible');
    });

    it('un modelo sin soporte de tools no recibe ninguna', async () => {
      llm.script(say('ok'));

      await run('hola', { model: { name: 'gemma:2b', capabilities: [] } });

      expect(llm.requests[0].tools).toEqual([]);
    });
  });

  describe('confirmación de las acciones sensibles', () => {
    const withMaintenance: readonly ToolGroupId[] = [...DEFAULT_ACTIVE_GROUPS, 'maintenance'];

    it('el usuario acepta: se ejecuta y el modelo recibe el resultado', async () => {
      tools.on('kodi_clean_audio_library', () => ({ content: 'limpiada', isError: false }));
      llm.script(askTools({ name: 'kodi_clean_audio_library' }), say('Limpia.'));
      approvalAnswer = true;

      const result = await run('limpia', { groups: withMaintenance });

      expect(approvals.map(c => c.name)).toEqual(['kodi_clean_audio_library']);
      expect(tools.calls.map(c => c.name)).toEqual(['kodi_clean_audio_library']);
      expect(result.messages[2].toolResult?.outcome).toBe('ok');
    });

    it('el usuario rechaza: no se ejecuta, el modelo recibe que rechazó y la conversación continúa', async () => {
      llm.script(askTools({ name: 'listenbrainz_delete_playlist' }), say('De acuerdo, no la borro.'));
      approvalAnswer = false;

      const result = await run('borra la playlist', {
        groups: [...DEFAULT_ACTIVE_GROUPS, 'listenbrainz-write']
      });

      expect(tools.calls).toEqual([]);
      expect(result.messages[2].toolResult?.outcome).toBe('rejected');
      expect(result.messages[2].content).toContain('rechazado');
      expect(result.messages[3].content).toBe('De acuerdo, no la borro.');
    });

    it('vaciar la cola también es sensible aunque la cola esté activa', async () => {
      llm.script(askTools({ name: 'kodi_playlist_clear' }), say('ok'));

      await run('vacía la cola');

      expect(approvals.map(c => c.name)).toEqual(['kodi_playlist_clear']);
    });

    it('una acción no sensible no pide confirmación', async () => {
      llm.script(askTools({ name: 'kodi_play_pause' }, { name: 'kodi_list_songs' }), say('ok'));

      await run('pausa');

      expect(approvals).toEqual([]);
      expect(tools.calls.length).toBe(2);
    });

    it('cancelar el turno con una confirmación pendiente la descarta sin ejecutar nada', async () => {
      const controller = new AbortController();
      const asked = deferred();
      const never = deferred<boolean>();
      approvalAnswer = never.promise;
      const original = hooks.requestApproval;
      hooks.requestApproval = call => {
        asked.resolve();
        return original(call);
      };
      llm.script(askTools({ name: 'kodi_clean_audio_library' }), say('no debería llegar'));

      try {
        const turn = run('limpia', { groups: withMaintenance, signal: controller.signal });
        await asked.promise;
        controller.abort();
        never.resolve(true);
        const result = await turn;

        expect(tools.calls).toEqual([]);
        expect(llm.requests.length).toBe(1);
        expect(result.messages.some(m => m.toolCalls?.length)).toBeFalse();
      } finally {
        hooks.requestApproval = original;
      }
    });
  });

  describe('resultados acotados', () => {
    it('un resultado demasiado largo se entrega recortado y con la indicación', async () => {
      tools.on('kodi_list_songs', () => ({ content: 'x'.repeat(MAX_RESULT_CHARS * 2), isError: false }));
      llm.script(askTools({ name: 'kodi_list_songs' }), say('ok'));

      const result = await run();

      const toolMessage = result.messages[2];

      expect(toolMessage.toolResult?.truncated).toBeTrue();
      expect(toolMessage.content.length).toBeLessThanOrEqual(MAX_RESULT_CHARS);
      expect(toolMessage.content.endsWith(TRUNCATION_MARKER)).toBeTrue();
      expect(llm.requests[1].messages.find(m => m.role === 'tool')?.content).toBe(toolMessage.content);
    });
  });

  describe('límite de rondas', () => {
    it('si el modelo no deja de pedir tools se detiene, avisa y no ejecuta más', async () => {
      for (let i = 0; i <= MAX_TOOL_ROUNDS; i++) {
        llm.script(askTools({ name: 'kodi_play_pause' }));
      }

      const result = await run('bucle');

      expect(tools.calls.length).toBe(MAX_TOOL_ROUNDS);
      expect(llm.requests.length).toBe(MAX_TOOL_ROUNDS + 1);
      const last = result.messages[result.messages.length - 1];

      expect(last.role).toBe('assistant');
      expect(last.content).toBe(ROUND_LIMIT_MESSAGE);
      expect(result.messages.some(m => m.toolCalls?.length && !m.toolCalls.every(c =>
        result.messages.some(r => r.toolResult?.callId === c.id)))).toBeFalse();
    });
  });

  describe('cancelar durante una tool', () => {
    it('conserva lo respondido y no deja llamadas sin resultado', async () => {
      const controller = new AbortController();
      const started = deferred();
      tools.on('kodi_list_songs', (_args, signal) => {
        started.resolve();
        return new Promise((_resolve, reject) =>
          signal?.addEventListener('abort', () => reject(new DOMException('abort', 'AbortError')))
        );
      });
      llm.script(askTools({ name: 'kodi_list_artists' }, { name: 'kodi_list_songs' }), say('no llega'));

      const turn = run('lista', { signal: controller.signal });
      await started.promise;
      controller.abort();
      const result = await turn;

      expect(llm.requests.length).toBe(1);
      const calls = callsOf(result);
      const answered = result.messages.map(m => m.toolResult?.callId).filter(Boolean);

      expect(calls.map(c => c.name)).toEqual(['kodi_list_artists']);
      expect(answered).toEqual([calls[0].id]);
      expect(result.error).toBeUndefined();
    });
  });

  describe('errores de conexión', () => {
    it('un fallo de Ollama vuelve en `error` con la conversación hasta ahí', async () => {
      const failure = new AssistantError('ollama-unreachable', 'No se puede contactar con Ollama');
      llm.script(() => {
        throw failure;
      });

      const result = await run('hola');

      expect(result.error).toBe(failure);
      expect(roles(result)).toEqual(['user']);
    });

    it('un fallo del MCP a mitad de turno conserva las tools ya respondidas', async () => {
      const failure = new AssistantError('mcp-unreachable', 'MCP caído');
      tools.on('kodi_list_songs', () => {
        throw failure;
      });
      llm.script(askTools({ name: 'kodi_list_artists' }, { name: 'kodi_list_songs' }));

      const result = await run('lista');

      expect(result.error).toBe(failure);
      const calls = callsOf(result);
      const answered = result.messages.map(m => m.toolResult?.callId).filter(Boolean);

      expect(answered.length).toBe(calls.length);
    });

    it('un error que no es de conexión no se oculta', async () => {
      llm.script(() => {
        throw new TypeError('bug');
      });

      await expectAsync(run('hola')).toBeRejectedWithError(TypeError, 'bug');
    });
  });
});
