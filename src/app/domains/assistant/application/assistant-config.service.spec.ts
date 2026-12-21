import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { DEFAULT_MODEL } from '../domain/rules/assistant-limits';
import { DEFAULT_ACTIVE_GROUPS } from '../domain/rules/tool-groups';
import { AssistantConfigService } from './assistant-config.service';

describe('AssistantConfigService', () => {
  function create(): AssistantConfigService {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    return TestBed.inject(AssistantConfigService);
  }

  beforeEach(() => localStorage.clear());

  afterEach(() => localStorage.clear());

  it('arranca con los valores por defecto acordados', () => {
    const config = create();

    expect(config.model()).toBe(DEFAULT_MODEL);
    expect(DEFAULT_MODEL).toBe('qwen3:8b');
    expect(config.activeGroups()).toEqual(['playback', 'library', 'queue']);
    expect(config.activeGroups()).toEqual(DEFAULT_ACTIVE_GROUPS);
  });

  it('no asume una URL de Ollama por defecto', () => {
    expect(create().ollamaUrl()).toBe('');
  });

  it('sin las URL está «sin configurar» y dice qué falta', () => {
    const config = create();

    expect(config.configured()).toBeFalse();
    expect(config.missing()).toEqual(['ollama-url', 'mcp-url', 'mcp-token']);

    config.setOllamaUrl('http://pc.local:11434');

    expect(config.missing()).toEqual(['mcp-url', 'mcp-token']);
  });

  it('con URL de Ollama, URL y token del MCP está configurado', () => {
    const config = create();

    config.setOllamaUrl('http://pc.local:11434');
    config.setMcpUrl('http://pc.local:3000/mcp');
    config.setMcpToken('secreto');

    expect(config.configured()).toBeTrue();
    expect(config.missing()).toEqual([]);
  });

  it('la configuración se conserva al recargar', () => {
    const first = create();
    first.setOllamaUrl(' http://pc.local:11434 ');
    first.setModel('llama3.1:8b');
    first.setMcpUrl('http://pc.local:3000/mcp');
    first.setMcpToken('secreto');
    first.setActiveGroups(['playback', 'maintenance']);

    const reloaded = create();

    expect(reloaded.ollamaUrl()).toBe('http://pc.local:11434');
    expect(reloaded.model()).toBe('llama3.1:8b');
    expect(reloaded.mcpUrl()).toBe('http://pc.local:3000/mcp');
    expect(reloaded.mcpToken()).toBe('secreto');
    expect(reloaded.activeGroups()).toEqual(['playback', 'maintenance']);
  });

  it('un valor vacío borra el ajuste, y un modelo vacío vuelve al de por defecto', () => {
    const config = create();
    config.setOllamaUrl('http://pc.local:11434');
    config.setModel('llama3.1:8b');

    config.setOllamaUrl('  ');
    config.setModel('');

    expect(create().ollamaUrl()).toBe('');
    expect(create().model()).toBe(DEFAULT_MODEL);
  });

  it('activar y desactivar un grupo lo refleja y conserva el orden de los grupos', () => {
    const config = create();

    config.toggleGroup('kodi-favourites');

    expect(config.activeGroups()).toEqual(['playback', 'library', 'queue', 'kodi-favourites']);

    config.toggleGroup('library');

    expect(config.activeGroups()).toEqual(['playback', 'queue', 'kodi-favourites']);
  });

  it('descarta ids de grupo desconocidos', () => {
    const config = create();

    config.setActiveGroups(['playback', 'inventado' as never]);

    expect(config.activeGroups()).toEqual(['playback']);
  });

  it('un valor corrupto en localStorage vuelve a los grupos por defecto', () => {
    localStorage.setItem('assistant-active-groups', '{no es json');

    expect(create().activeGroups()).toEqual(DEFAULT_ACTIVE_GROUPS);
  });

  it('los ajustes para los repositorios siguen a los signals', () => {
    const config = create();

    config.setOllamaUrl('http://a:11434');
    config.setMcpUrl('http://b:3000/mcp');
    config.setMcpToken('t');

    expect(config.ollamaSettings()).toEqual({ url: 'http://a:11434' });
    expect(config.mcpSettings()).toEqual({ url: 'http://b:3000/mcp', token: 't' });
  });

  describe('proveedor OpenAI-compatible', () => {
    it('el proveedor por defecto es Ollama y no hay URL ni API key del otro', () => {
      const config = create();

      expect(config.provider()).toBe('ollama');
      expect(config.openAiUrl()).toBe('');
      expect(config.openAiKey()).toBe('');
    });

    it('con OpenAI-compatible falta su URL, no la de Ollama', () => {
      const config = create();
      config.setMcpUrl('http://pc.local:3000/mcp');
      config.setMcpToken('secreto');

      config.setProvider('openai-compatible');

      expect(config.missing()).toEqual(['openai-url']);

      config.setOpenAiUrl('http://pc.local:1234/v1');

      expect(config.configured()).toBeTrue();
    });

    it('la API key es opcional: sin ella el asistente está configurado', () => {
      const config = create();
      config.setProvider('openai-compatible');
      config.setOpenAiUrl('http://pc.local:1234/v1');
      config.setMcpUrl('http://pc.local:3000/mcp');
      config.setMcpToken('secreto');

      expect(config.openAiKey()).toBe('');
      expect(config.configured()).toBeTrue();
      expect(config.openAiSettings()).toEqual({ url: 'http://pc.local:1234/v1', apiKey: '' });
    });

    it('cada proveedor recuerda su modelo y el de OpenAI no tiene valor por defecto', () => {
      const config = create();
      config.setModel('llama3.1:8b');

      config.setProvider('openai-compatible');

      expect(config.model()).toBe('');
      config.setModel('gpt-local');

      expect(config.model()).toBe('gpt-local');

      config.setProvider('ollama');

      expect(config.model()).toBe('llama3.1:8b');
    });

    it('el proveedor, la URL, la API key y el modelo se conservan al recargar', () => {
      const config = create();
      config.setProvider('openai-compatible');
      config.setOpenAiUrl(' http://pc.local:1234/v1 ');
      config.setOpenAiKey('sk-1');
      config.setModel('gpt-local');

      const reloaded = create();

      expect(reloaded.provider()).toBe('openai-compatible');
      expect(reloaded.openAiUrl()).toBe('http://pc.local:1234/v1');
      expect(reloaded.openAiKey()).toBe('sk-1');
      expect(reloaded.model()).toBe('gpt-local');
    });

    it('un proveedor guardado que no existe vuelve a Ollama', () => {
      localStorage.setItem('assistant-provider', 'otro');

      expect(create().provider()).toBe('ollama');
    });
  });
});
