import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { AssistantError } from '../domain/entities/assistant-error.entity';
import { LlmRepository } from '../domain/repositories/llm.repository';
import { ToolsRepository } from '../domain/repositories/tools.repository';
import { AssistantConfigService } from './assistant-config.service';
import { AssistantFacade } from './assistant.facade';
import {
  FakeLlmRepository,
  FakeToolsRepository,
  askTools,
  deferred,
  say
} from './testing/fake-repositories';
import { SendMessageUseCase } from './use-cases/send-message.use-case';

describe('AssistantFacade', () => {
  let llm: FakeLlmRepository;
  let tools: FakeToolsRepository;
  let config: AssistantConfigService;
  let facade: AssistantFacade;

  beforeEach(() => {
    localStorage.clear();
    llm = new FakeLlmRepository();
    tools = new FakeToolsRepository(['kodi_play_pause', 'kodi_clean_audio_library']);

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        AssistantFacade,
        SendMessageUseCase,
        { provide: LlmRepository, useValue: llm },
        { provide: ToolsRepository, useValue: tools }
      ]
    });
    config = TestBed.inject(AssistantConfigService);
    facade = TestBed.inject(AssistantFacade);
  });

  afterEach(() => localStorage.clear());

  function configure(): void {
    config.setOllamaUrl('http://pc.local:11434');
    config.setMcpUrl('http://pc.local:3000/mcp');
    config.setMcpToken('secreto');
  }

  it('arranca vacío, inactivo y sin error', () => {
    expect(facade.messages()).toEqual([]);
    expect(facade.status()).toBe('idle');
    expect(facade.error()).toBeNull();
    expect(facade.pendingApproval()).toBeNull();
    expect(facade.busy()).toBeFalse();
  });

  describe('sin configurar', () => {
    it('no envía nada ni intenta conectar, y dice qué falta', async () => {
      llm.script(say('no debería'));

      await facade.send('hola');

      expect(facade.configured()).toBeFalse();
      expect(facade.missing()).toEqual(['ollama-url']);
      expect(facade.messages()).toEqual([]);
      expect(llm.requests).toEqual([]);
    });
  });

  describe('enviar un mensaje', () => {
    beforeEach(configure);

    it('añade el mensaje y la respuesta, y vuelve a inactivo', async () => {
      llm.script(say('Hola'));

      await facade.send('  buenas  ');

      expect(facade.messages().map(m => [m.role, m.content])).toEqual([
        ['user', 'buenas'],
        ['assistant', 'Hola']
      ]);

      expect(facade.status()).toBe('idle');
    });

    it('ignora un mensaje vacío', async () => {
      await facade.send('   ');

      expect(facade.messages()).toEqual([]);
      expect(llm.requests).toEqual([]);
    });

    it('mientras genera, el estado es «generando» y la respuesta en curso está en los mensajes', async () => {
      const release = deferred();
      const firstSent = deferred();
      llm.script(async function* () {
        yield { content: 'Mitad' };
        firstSent.resolve();
        await release.promise;
        yield { content: ' y mitad' };
      });

      const turn = facade.send('hola');
      await firstSent.promise;

      expect(facade.status()).toBe('generating');
      expect(facade.busy()).toBeTrue();
      expect(facade.messages()[1].content).toBe('Mitad');

      release.resolve();
      await turn;

      expect(facade.messages()[1].content).toBe('Mitad y mitad');
      expect(facade.status()).toBe('idle');
    });

    it('no admite un segundo mensaje mientras hay un turno en curso', async () => {
      const release = deferred();
      llm.script(async function* () {
        await release.promise;
        yield { content: 'ok' };
      });

      const turn = facade.send('uno');
      await facade.send('dos');
      release.resolve();
      await turn;

      expect(facade.messages().filter(m => m.role === 'user').length).toBe(1);
    });

    it('los grupos activos se aplican al siguiente mensaje', async () => {
      llm.script(say('a'), say('b'));
      tools.tools = [...tools.tools, { name: 'kodi_favourite_current', description: '', inputSchema: {} }];

      await facade.send('uno');
      facade.toggleGroup('kodi-favourites');
      await facade.send('dos');

      expect(llm.requests[0].tools.map(t => t.name)).not.toContain('kodi_favourite_current');
      expect(llm.requests[1].tools.map(t => t.name)).toContain('kodi_favourite_current');
      expect(facade.activeGroups()).toContain('kodi-favourites');
    });
  });

  describe('errores', () => {
    beforeEach(configure);

    it('un fallo de Ollama deja el estado en «error» con el error, y el mensaje del usuario en la conversación', async () => {
      const failure = new AssistantError('ollama-unreachable', 'Ollama no responde');
      llm.script(() => {
        throw failure;
      });

      await facade.send('hola');

      expect(facade.status()).toBe('error');
      expect(facade.error()).toBe(failure);
      expect(facade.messages().map(m => m.role)).toEqual(['user']);
    });

    it('un fallo del MCP al listar las tools también se refleja', async () => {
      const failure = new AssistantError('mcp-unauthorized', 'Token inválido');
      tools.listToolsError = failure;

      await facade.send('hola');

      expect(facade.status()).toBe('error');
      expect(facade.error()?.kind).toBe('mcp-unauthorized');
    });

    it('el error se limpia al enviar el siguiente mensaje', async () => {
      llm.script(() => {
        throw new AssistantError('ollama-unreachable', 'x');
      }, say('ya va'));

      await facade.send('uno');
      await facade.send('dos');

      expect(facade.error()).toBeNull();
      expect(facade.status()).toBe('idle');
    });
  });

  describe('confirmación pendiente', () => {
    beforeEach(() => {
      configure();
      config.setActiveGroups(['playback', 'maintenance']);
    });

    async function untilPending(): Promise<void> {
      while (!facade.pendingApproval()) {
        await Promise.resolve();
      }
    }

    it('espera la decisión: expone la llamada y el estado «esperando confirmación»', async () => {
      llm.script(askTools({ name: 'kodi_clean_audio_library' }), say('Limpia.'));

      const turn = facade.send('limpia');
      await untilPending();

      expect(facade.pendingApproval()?.name).toBe('kodi_clean_audio_library');
      expect(facade.status()).toBe('awaiting-approval');
      expect(facade.busy()).toBeTrue();
      expect(tools.calls).toEqual([]);

      facade.approve();
      await turn;

      expect(tools.calls.map(c => c.name)).toEqual(['kodi_clean_audio_library']);
      expect(facade.pendingApproval()).toBeNull();
      expect(facade.status()).toBe('idle');
    });

    it('rechazar entrega al modelo que el usuario rechazó', async () => {
      llm.script(askTools({ name: 'kodi_clean_audio_library' }), say('No la limpio.'));

      const turn = facade.send('limpia');
      await untilPending();
      facade.reject();
      await turn;

      expect(tools.calls).toEqual([]);
      expect(facade.messages().find(m => m.role === 'tool')?.toolResult?.outcome).toBe('rejected');
      expect(facade.status()).toBe('idle');
    });

    it('cancelar con una confirmación pendiente la descarta y deja el chat listo', async () => {
      llm.script(askTools({ name: 'kodi_clean_audio_library' }), say('no llega'));

      const turn = facade.send('limpia');
      await untilPending();
      facade.cancel();
      await turn;

      expect(tools.calls).toEqual([]);
      expect(facade.pendingApproval()).toBeNull();
      expect(facade.status()).toBe('idle');
      expect(llm.requests.length).toBe(1);
    });
  });

  describe('interrumpir', () => {
    beforeEach(configure);

    it('conserva lo recibido y el chat queda listo para otro mensaje', async () => {
      const firstSent = deferred();
      llm.script(async function* (_request, signal) {
        yield { content: 'Parcial' };
        firstSent.resolve();
        await new Promise<void>(resolve => signal?.addEventListener('abort', () => resolve()));
      }, say('Otra'));

      const turn = facade.send('largo');
      await firstSent.promise;
      facade.cancel();
      await turn;

      expect(facade.messages()[1].content).toBe('Parcial');
      expect(facade.status()).toBe('idle');

      await facade.send('otro');

      expect(facade.messages().length).toBe(4);
    });
  });

  describe('nueva conversación', () => {
    beforeEach(configure);

    it('vacía el historial y el modelo no recibe nada de lo anterior', async () => {
      llm.script(say('uno'), say('dos'));

      await facade.send('primero');
      facade.newConversation();

      expect(facade.messages()).toEqual([]);
      expect(facade.error()).toBeNull();

      await facade.send('segundo');

      const sent = llm.requests[1].messages.map(m => m.content);

      expect(sent).not.toContain('primero');
      expect(sent).not.toContain('uno');
      expect(sent).toContain('segundo');
    });

    it('limpia también un error anterior', async () => {
      llm.script(() => {
        throw new AssistantError('ollama-error', 'x');
      });
      await facade.send('hola');

      facade.newConversation();

      expect(facade.status()).toBe('idle');
      expect(facade.error()).toBeNull();
    });
  });

  describe('modelos', () => {
    beforeEach(configure);

    it('lista los modelos con sus capacidades y marca el elegido', async () => {
      llm.models = [
        { name: 'gemma:2b', capabilities: [] },
        { name: 'qwen3:8b', capabilities: ['tools', 'thinking'] }
      ];

      await facade.loadModels();

      expect(facade.models().map(m => m.name)).toEqual(['gemma:2b', 'qwen3:8b']);
      expect(facade.selectedModel()?.name).toBe('qwen3:8b');
      expect(facade.modelLacksTools()).toBeFalse();
    });

    it('expone el nombre del modelo elegido aunque Ollama no lo liste', () => {
      expect(facade.modelName()).toBe('qwen3:8b');

      facade.selectModel('llama3.1:8b');

      expect(facade.modelName()).toBe('llama3.1:8b');
      expect(facade.selectedModel()).toBeNull();
    });

    it('un modelo sin soporte de tools se avisa', async () => {
      llm.models = [{ name: 'gemma:2b', capabilities: [] }];
      await facade.loadModels();

      facade.selectModel('gemma:2b');

      expect(facade.modelLacksTools()).toBeTrue();
    });

    it('el modelo elegido se usa en la petición y se conserva en la configuración', async () => {
      llm.models = [{ name: 'llama3.1:8b', capabilities: ['tools'] }];
      llm.script(say('ok'));

      facade.selectModel('llama3.1:8b');
      await facade.send('hola');

      expect(llm.requests[0].model.name).toBe('llama3.1:8b');
      expect(config.model()).toBe('llama3.1:8b');
    });

    it('si Ollama no responde al listar, el error se refleja', async () => {
      llm.listModelsError = new AssistantError('ollama-unreachable', 'sin Ollama');

      await facade.loadModels();

      expect(facade.status()).toBe('error');
      expect(facade.error()?.kind).toBe('ollama-unreachable');
    });
  });

  describe('proveedor OpenAI-compatible', () => {
    beforeEach(() => {
      config.setProvider('openai-compatible');
      config.setOpenAiUrl('http://pc.local:1234/v1');
      config.setMcpUrl('http://pc.local:3000/mcp');
      config.setMcpToken('secreto');
    });

    it('está configurado sin API key y sin URL de Ollama', () => {
      expect(facade.provider()).toBe('openai-compatible');
      expect(facade.configured()).toBeTrue();
    });

    it('sin modelo elegido no llama al modelo y pide elegir uno', async () => {
      await facade.send('hola');

      expect(llm.requests).toEqual([]);
      expect(facade.status()).toBe('error');
      expect(facade.error()?.message).toContain('No hay modelo elegido');
    });

    it('con modelo elegido lo usa en la petición', async () => {
      llm.models = [{ name: 'llama-3.1-8b', capabilities: ['tools'] }];
      llm.script(say('hola'));
      config.setModel('llama-3.1-8b');

      await facade.send('hola');

      expect(llm.requests[0].model.name).toBe('llama-3.1-8b');
      expect(facade.status()).toBe('idle');
    });

    it('si el servidor no lista modelos, el modelo escrito a mano se prueba igualmente', async () => {
      llm.listModelsError = new AssistantError('openai-error', 'sin /models');
      llm.script(say('hola'));
      config.setModel('mi-modelo');

      await facade.send('hola');

      expect(llm.requests[0].model).toEqual({ name: 'mi-modelo', capabilities: [] });
      expect(facade.error()).toBeNull();
    });

    it('al cargar los modelos sin lista no marca error: se escribe a mano', async () => {
      llm.listModelsError = new AssistantError('openai-error', 'sin /models');

      await facade.loadModels();

      expect(facade.models()).toEqual([]);
      expect(facade.error()).toBeNull();
      expect(facade.status()).toBe('idle');
    });

    it('al cambiar de proveedor la lista de modelos cacheada se vuelve a pedir', async () => {
      config.setModel('llama-3.1-8b');
      llm.models = [{ name: 'llama-3.1-8b', capabilities: ['tools'] }];
      await facade.loadModels();
      llm.script(say('uno'), say('dos'));
      await facade.send('a');

      config.setProvider('ollama');
      config.setOllamaUrl('http://pc.local:11434');
      llm.models = [{ name: 'qwen3:8b', capabilities: ['tools'] }];
      await facade.send('b');

      expect(llm.requests[1].model.name).toBe('qwen3:8b');
      expect(facade.models().map(m => m.name)).toEqual(['qwen3:8b']);
    });
  });

  describe('cerrar', () => {
    it('cancela y libera la sesión con el servidor MCP', async () => {
      await facade.close();

      expect(tools.closed).toBe(1);
    });
  });

  describe('aviso de las tools', () => {
    it('lo expone sin marcar el turno como fallido y lo borra en una conversación nueva', async () => {
      configure();
      const warning = new AssistantError('mcp-unreachable', 'sin respuesta');
      spyOn(tools, 'takeWarning').and.returnValue(warning);
      llm.script(say('hola'));

      await facade.send('hola');

      expect(facade.warning()).toBe(warning);
      expect(facade.error()).toBeNull();
      expect(facade.status()).toBe('idle');

      facade.newConversation();

      expect(facade.warning()).toBeNull();
    });
  });
});
