import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular/standalone';

import { AssistantFacade } from '../../../application/assistant.facade';
import { AssistantError } from '../../../domain/entities/assistant-error.entity';
import { MessageFactory } from '../../../domain/entities/message.entity';
import { ToolResultFactory } from '../../../domain/entities/tool-result.entity';
import { FakeAssistantFacade } from '../../testing/fake-assistant-facade';
import { AssistantPageComponent } from './assistant-page.component';

describe('AssistantPageComponent', () => {
  let facade: FakeAssistantFacade;
  let fixture: ComponentFixture<AssistantPageComponent>;
  let component: AssistantPageComponent;
  let router: Router;

  beforeEach(async () => {
    facade = new FakeAssistantFacade();

    await TestBed.configureTestingModule({
      imports: [AssistantPageComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideIonicAngular(),
        provideRouter([]),
        { provide: AssistantFacade, useValue: facade }
      ]
    }).compileComponents();

    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(AssistantPageComponent);
    component = fixture.componentInstance;
  });

  const el = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const render = async (): Promise<void> => {
    fixture.detectChanges();
    await fixture.whenStable();
  };
  const text = (): string => el().textContent ?? '';

  function type(value: string): void {
    component.onDraftInput(new CustomEvent('ionInput', { detail: { value } }));
  }

  describe('sin configurar', () => {
    beforeEach(() => facade.missing.set(['ollama-url']));

    it('dice qué falta y cómo configurarlo, sin conversación', async () => {
      await render();

      expect(text()).toContain('El asistente aún no está configurado');
      expect(text()).toContain('Falta la URL de Ollama.');
      expect(el().querySelector('app-chat-item')).toBeNull();
    });

    it('con varias cosas pendientes, las enumera', async () => {
      facade.missing.set(['ollama-url', 'openai-url']);

      await render();

      expect(text()).toContain('la URL de Ollama y la URL base del servidor OpenAI-compatible');
    });

    it('no envía nada aunque haya texto escrito', async () => {
      await render();
      type('hola');

      await component.onSend();

      expect(facade.sent).toEqual([]);
    });

    it('lleva a Ajustes', async () => {
      const navigate = spyOn(router, 'navigateByUrl').and.resolveTo(true);
      await render();

      component.onOpenSettings();

      expect(navigate).toHaveBeenCalledWith('/settings');
    });
  });

  describe('configurado', () => {
    it('sin mensajes invita a empezar', async () => {
      await render();

      expect(text()).toContain('Pídele algo a tu Kodi');
      expect(text()).not.toContain('no está configurado');
    });

    it('pinta la conversación: usuario, tool con su resultado y respuesta', async () => {
      const call = { id: 'c1', name: 'kodi_play_pause', arguments: {} };
      facade.messages.set([
        MessageFactory.user('pausa'),
        MessageFactory.assistant('', { toolCalls: [call] }),
        MessageFactory.tool(ToolResultFactory.executed(call, { content: 'pausado', isError: false })),
        MessageFactory.assistant('Hecho.')
      ]);

      await render();

      const items = el().querySelectorAll('app-chat-item');

      expect(items.length).toBe(3);
      expect(text()).toContain('pausa');
      expect(text()).toContain('kodi_play_pause');
      expect(text()).toContain('Hecho.');
    });

    it('mientras genera sin haber soltado nada aún, dice que está pensando', async () => {
      facade.messages.set([MessageFactory.user('hola')]);
      facade.status.set('generating');

      await render();

      expect(text()).toContain('Pensando');
    });

    it('con la respuesta ya en curso deja de decir «pensando»', async () => {
      facade.messages.set([MessageFactory.user('hola'), MessageFactory.assistant('Ho')]);
      facade.status.set('generating');

      await render();

      expect(text()).not.toContain('Pensando');
    });
  });

  describe('enviar', () => {
    it('envía el texto, vacía la caja y no envía vacío', async () => {
      await render();

      await component.onSend();
      type('  pon música  ');
      await component.onSend();

      expect(facade.sent).toEqual(['  pon música  ']);
      expect(component.draft()).toBe('');
    });

    it('Intro envía y Mayús+Intro no', async () => {
      await render();
      type('hola');

      const shiftEnter = new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, cancelable: true });
      component.onEnter(shiftEnter);

      expect(facade.sent).toEqual([]);
      expect(shiftEnter.defaultPrevented).toBeFalse();

      const enter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
      component.onEnter(enter);

      expect(enter.defaultPrevented).toBeTrue();
      expect(facade.sent).toEqual(['hola']);
    });

    it('no se puede enviar mientras hay un turno en curso', async () => {
      facade.status.set('generating');
      await render();
      type('otro');

      await component.onSend();

      expect(component.canSend()).toBeFalse();
      expect(facade.sent).toEqual([]);
    });
  });

  describe('interrumpir y nueva conversación', () => {
    it('mientras genera se ofrece interrumpir, no enviar', async () => {
      facade.status.set('generating');
      await render();

      expect(el().querySelector('.assistant-stop')).not.toBeNull();
      expect(el().querySelector('.assistant-send')).toBeNull();

      component.onCancel();

      expect(facade.cancels).toBe(1);
    });

    it('en reposo se ofrece enviar, no interrumpir', async () => {
      await render();

      expect(el().querySelector('.assistant-send')).not.toBeNull();
      expect(el().querySelector('.assistant-stop')).toBeNull();
    });

    it('nueva conversación se delega en la facade y está desactivada si no hay nada', async () => {
      await render();
      const button = el().querySelector('.assistant-new') as HTMLIonButtonElement;

      expect(button.disabled).toBeTrue();

      facade.messages.set([MessageFactory.user('hola')]);
      await render();

      expect(button.disabled).toBeFalse();

      component.onNewConversation();

      expect(facade.newConversations).toBe(1);
    });
  });

  describe('errores de conexión', () => {
    async function showError(kind: ConstructorParameters<typeof AssistantError>[0]): Promise<void> {
      facade.error.set(new AssistantError(kind, 'texto original'));
      facade.status.set('error');
      await render();
    }

    it('Ollama no responde: dice que falla Ollama y sugiere comprobar la URL y el origen', async () => {
      await showError('ollama-unreachable');

      const alert = el().querySelector('[role="alert"]')?.textContent ?? '';

      expect(alert).toContain('No se puede contactar con Ollama');
      expect(alert).toContain('URL de Ollama');
      expect(alert).toContain('OLLAMA_ORIGINS');
      expect(alert).toContain('texto original');
    });

    it('token del MCP inválido: lo dice', async () => {
      await showError('mcp-unauthorized');

      expect(el().querySelector('[role="alert"]')?.textContent).toContain(
        'El token del servidor MCP no es válido'
      );
    });

    it('servidor MCP inaccesible: dice que falla el servidor MCP y sugiere la URL y el origen', async () => {
      await showError('mcp-unreachable');

      const alert = el().querySelector('[role="alert"]')?.textContent ?? '';

      expect(alert).toContain('No se puede contactar con el servidor MCP');
      expect(alert).toContain('MCP_CORS_ORIGINS');
    });

    it('aviso del MCP: dice la causa y que sigue con las herramientas de la app', async () => {
      facade.warning.set(new AssistantError('mcp-unreachable', 'sin respuesta'));

      await render();

      const warning = el().querySelector('.assistant-warning')?.textContent ?? '';

      expect(warning).toContain('No se puede contactar con el servidor MCP');
      expect(warning).toContain('Sigo con las herramientas de la app');
      expect(el().querySelector('[role="alert"]')).toBeNull();
    });

    it('sin error no hay aviso', async () => {
      await render();

      expect(el().querySelector('[role="alert"]')).toBeNull();
    });

    it('un error no se muestra si el asistente está sin configurar', async () => {
      facade.missing.set(['ollama-url']);
      await showError('ollama-unreachable');

      expect(el().querySelector('[role="alert"]')).toBeNull();
    });
  });

  describe('confirmación en línea', () => {
    const sensitive = { id: 'c1', name: 'kodi_clean_audio_library', arguments: {} };

    beforeEach(() => {
      facade.messages.set([MessageFactory.user('limpia'), MessageFactory.assistant('', { toolCalls: [sensitive] })]);
      facade.pendingApproval.set(sensitive);
      facade.status.set('awaiting-approval');
    });

    it('muestra la tarjeta dentro de la conversación, no un modal', async () => {
      await render();

      expect(el().querySelector('app-chat-item [role="group"]')).not.toBeNull();
      expect(el().querySelector('ion-modal, ion-alert')).toBeNull();
    });

    it('Aceptar y Rechazar llegan a la facade', async () => {
      await render();

      (el().querySelector('.chat-item__approve') as HTMLElement).click();
      (el().querySelector('.chat-item__reject') as HTMLElement).click();

      expect(facade.approvals).toBe(1);
      expect(facade.rejections).toBe(1);
    });
  });

  describe('modelo y grupos de tools', () => {
    it('el panel está cerrado al abrir y se abre y se cierra con el botón', async () => {
      await render();

      expect(el().querySelector('.assistant-options')).toBeNull();

      component.onToggleOptions();
      await render();

      expect(el().querySelector('app-model-selector')).not.toBeNull();
      expect(el().querySelector('app-tool-groups')).not.toBeNull();

      component.onToggleOptions();
      await render();

      expect(el().querySelector('.assistant-options')).toBeNull();
    });

    it('sin configurar no hay panel, aunque se pida', async () => {
      facade.missing.set(['ollama-url']);
      component.onToggleOptions();

      await render();

      expect(el().querySelector('.assistant-options')).toBeNull();
    });

    it('al abrir la página configurada carga los modelos; sin configurar, no conecta', async () => {
      await render();

      expect(facade.modelLoads).toBe(1);

      facade.missing.set(['ollama-url']);
      const second = TestBed.createComponent(AssistantPageComponent);
      second.detectChanges();

      expect(facade.modelLoads).toBe(1);
    });

    it('elegir un modelo y activar un grupo llegan a la facade', async () => {
      component.onToggleOptions();
      await render();

      const selector = fixture.debugElement.query((d) => d.name === 'app-model-selector');
      selector.componentInstance.modelChange.emit('gemma:2b');
      const groups = fixture.debugElement.query((d) => d.name === 'app-tool-groups');
      groups.componentInstance.groupToggle.emit('kodi-favourites');

      expect(facade.selectedModels).toEqual(['gemma:2b']);
      expect(facade.toggledGroups).toEqual(['kodi-favourites']);
    });

    it('al selector le llega el modelo configurado y los instalados', async () => {
      facade.models.set([{ name: 'qwen3:8b', capabilities: ['tools'] }]);
      facade.modelName.set('qwen3:8b');
      component.onToggleOptions();

      await render();

      const selector = fixture.debugElement.query((d) => d.name === 'app-model-selector');

      expect(selector.componentInstance.selected()).toBe('qwen3:8b');
      expect(selector.componentInstance.models().length).toBe(1);
    });
  });

  it('al salir de la página libera la sesión con el servidor MCP', async () => {
    await render();

    fixture.destroy();

    expect(facade.closes).toBe(1);
  });
});
