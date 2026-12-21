import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular/standalone';

import { AssistantConfigService } from '../../../application/assistant-config.service';
import { AssistantSettingsComponent } from './assistant-settings.component';

describe('AssistantSettingsComponent', () => {
  let fixture: ComponentFixture<AssistantSettingsComponent>;
  let component: AssistantSettingsComponent;

  function create(): HTMLElement {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [AssistantSettingsComponent],
      providers: [provideZonelessChangeDetection(), provideIonicAngular()]
    });
    fixture = TestBed.createComponent(AssistantSettingsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const change = (value: string): CustomEvent => new CustomEvent('ionChange', { detail: { value } });

  beforeEach(() => localStorage.clear());

  afterEach(() => localStorage.clear());

  it('pide la URL de Ollama, la URL del MCP y el token', () => {
    const el = create();

    expect(el.querySelector('.assistant-settings__ollama-url')).not.toBeNull();
    expect(el.querySelector('.assistant-settings__mcp-url')).not.toBeNull();
    expect(el.querySelector('.assistant-settings__mcp-token')).not.toBeNull();
  });

  it('el token va en un campo de contraseña, y las URL no', () => {
    const el = create();

    expect(el.querySelector('.assistant-settings__mcp-token')?.getAttribute('type')).toBe('password');
    expect(el.querySelector('.assistant-settings__ollama-url')?.getAttribute('type')).toBe('url');
    expect(el.querySelector('.assistant-settings__mcp-url')?.getAttribute('type')).toBe('url');
  });

  it('lo escrito se guarda en la configuración', () => {
    create();
    const config = TestBed.inject(AssistantConfigService);

    component.onOllamaUrlChange(change(' http://pc.local:11434 '));
    component.onMcpUrlChange(change('http://pc.local:3000/mcp'));
    component.onMcpTokenChange(change('secreto'));

    expect(config.ollamaUrl()).toBe('http://pc.local:11434');
    expect(config.mcpUrl()).toBe('http://pc.local:3000/mcp');
    expect(config.mcpToken()).toBe('secreto');
    expect(config.configured()).toBeTrue();
  });

  it('persiste: al volver a abrir la sección se ven los valores guardados', () => {
    create();
    const config = TestBed.inject(AssistantConfigService);
    config.setOllamaUrl('http://pc.local:11434');
    config.setMcpUrl('http://pc.local:3000/mcp');
    config.setMcpToken('secreto');

    const el = create();

    expect((el.querySelector('.assistant-settings__ollama-url') as HTMLIonInputElement).value).toBe(
      'http://pc.local:11434'
    );

    expect((el.querySelector('.assistant-settings__mcp-url') as HTMLIonInputElement).value).toBe(
      'http://pc.local:3000/mcp'
    );
  });

  it('el token guardado no aparece como texto en la sección', () => {
    create();
    TestBed.inject(AssistantConfigService).setMcpToken('secreto-que-no-se-ve');
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('secreto-que-no-se-ve');
  });

  it('vaciar un campo borra el ajuste', () => {
    create();
    const config = TestBed.inject(AssistantConfigService);
    config.setMcpToken('secreto');

    component.onMcpTokenChange(change(''));

    expect(config.mcpToken()).toBe('');
    expect(config.missing()).toContain('mcp-token');
  });

  describe('proveedor OpenAI-compatible', () => {
    it('por defecto muestra la URL de Ollama y no los campos del otro proveedor', () => {
      const el = create();

      expect(el.querySelector('.assistant-settings__provider')).not.toBeNull();
      expect(el.querySelector('.assistant-settings__ollama-url')).not.toBeNull();
      expect(el.querySelector('.assistant-settings__openai-url')).toBeNull();
      expect(el.querySelector('.assistant-settings__openai-key')).toBeNull();
    });

    it('al elegir OpenAI-compatible muestra su URL y su API key en lugar de la de Ollama', () => {
      const el = create();
      const config = TestBed.inject(AssistantConfigService);

      component.onProviderChange(change('openai-compatible'));
      fixture.detectChanges();

      expect(config.provider()).toBe('openai-compatible');
      expect(el.querySelector('.assistant-settings__ollama-url')).toBeNull();
      expect(el.querySelector('.assistant-settings__openai-url')).not.toBeNull();
      expect(el.querySelector('.assistant-settings__openai-key')).not.toBeNull();
    });

    it('la API key va en un campo de contraseña y avisa de que se guarda en el navegador', () => {
      localStorage.setItem('assistant-provider', 'openai-compatible');
      const el = create();

      expect(el.querySelector('.assistant-settings__openai-key')?.getAttribute('type')).toBe('password');
      expect(el.querySelector('.assistant-settings__key-warning')?.textContent).toContain('se guarda en este navegador');
    });

    it('lo escrito se guarda en la configuración y un proveedor desconocido se ignora', () => {
      create();
      const config = TestBed.inject(AssistantConfigService);

      component.onProviderChange(change('otro'));

      expect(config.provider()).toBe('ollama');

      component.onProviderChange(change('openai-compatible'));
      component.onOpenAiUrlChange(change(' http://pc.local:1234/v1 '));
      component.onOpenAiKeyChange(change('sk-1'));

      expect(config.openAiUrl()).toBe('http://pc.local:1234/v1');
      expect(config.openAiKey()).toBe('sk-1');
    });
  });
});
