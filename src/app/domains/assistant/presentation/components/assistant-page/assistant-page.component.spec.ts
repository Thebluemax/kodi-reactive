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
    beforeEach(() => facade.missing.set(['ollama-url', 'mcp-url', 'mcp-token']));

    it('dice qué falta y cómo configurarlo, sin conversación', async () => {
      await render();

      expect(text()).toContain('El asistente aún no está configurado');
      expect(text()).toContain('la URL de Ollama, la URL del servidor MCP y el token del servidor MCP');
      expect(el().querySelector('app-chat-item')).toBeNull();
    });

    it('con solo una cosa pendiente, nombra solo esa', async () => {
      facade.missing.set(['mcp-token']);

      await render();

      expect(text()).toContain('Falta el token del servidor MCP.');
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

  it('al salir de la página libera la sesión con el servidor MCP', async () => {
    await render();

    fixture.destroy();

    expect(facade.closes).toBe(1);
  });
});
