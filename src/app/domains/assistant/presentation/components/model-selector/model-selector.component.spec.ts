import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular/standalone';

import { LlmModel } from '../../../domain/entities/llm-model.entity';
import { ModelSelectorComponent } from './model-selector.component';

describe('ModelSelectorComponent', () => {
  let fixture: ComponentFixture<ModelSelectorComponent>;
  let component: ModelSelectorComponent;

  const withTools: LlmModel = { name: 'qwen3:8b', capabilities: ['tools', 'thinking'] };
  const noTools: LlmModel = { name: 'gemma:2b', capabilities: [] };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ModelSelectorComponent],
      providers: [provideZonelessChangeDetection(), provideIonicAngular()]
    }).compileComponents();

    fixture = TestBed.createComponent(ModelSelectorComponent);
    component = fixture.componentInstance;
  });

  function render(models: readonly LlmModel[], selected: string): HTMLElement {
    fixture.componentRef.setInput('models', models);
    fixture.componentRef.setInput('selected', selected);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('lista los modelos indicando cuáles soportan tools', () => {
    render([noTools, withTools], 'qwen3:8b');

    expect(component.options().map(o => o.label)).toEqual([
      'gemma:2b · sin tools',
      'qwen3:8b · con tools'
    ]);
  });

  it('si el elegido no declara tools, avisa de que no podrá ejecutar acciones', () => {
    const el = render([noTools, withTools], 'gemma:2b');

    expect(component.lacksTools()).toBeTrue();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('no ejecutar acciones');
  });

  it('si el elegido soporta tools, no avisa', () => {
    const el = render([noTools, withTools], 'qwen3:8b');

    expect(component.lacksTools()).toBeFalse();
    expect(el.querySelector('[role="alert"]')).toBeNull();
  });

  it('un modelo configurado que Ollama no lista se conserva, marcado como no instalado, sin avisar de tools', () => {
    const el = render([withTools], 'llama3.1:8b');

    expect(component.options()[0]).toEqual({ name: 'llama3.1:8b', label: 'llama3.1:8b · no instalado' });
    expect(component.lacksTools()).toBeFalse();
    expect(el.querySelector('[role="alert"]')).toBeNull();
  });

  it('sin modelos conocidos muestra solo el configurado', () => {
    render([], 'qwen3:8b');

    expect(component.options().map(o => o.name)).toEqual(['qwen3:8b']);
  });

  it('emite el modelo elegido, y no uno que ya era el elegido', () => {
    render([noTools, withTools], 'qwen3:8b');
    const chosen: string[] = [];
    component.modelChange.subscribe(name => chosen.push(name));

    component.onChange(new CustomEvent('ionChange', { detail: { value: 'gemma:2b' } }));
    component.onChange(new CustomEvent('ionChange', { detail: { value: 'qwen3:8b' } }));
    component.onChange(new CustomEvent('ionChange', { detail: { value: undefined } }));

    expect(chosen).toEqual(['gemma:2b']);
  });

  describe('proveedor sin capacidades (OpenAI-compatible)', () => {
    const server: LlmModel = { name: 'llama-3.1-8b', capabilities: ['tools'] };

    function renderServer(models: readonly LlmModel[], selected: string): HTMLElement {
      fixture.componentRef.setInput('showCapabilities', false);
      return render(models, selected);
    }

    it('lista los modelos sin indicar «con tools»', () => {
      renderServer([server], 'llama-3.1-8b');

      expect(component.options().map(o => o.label)).toEqual(['llama-3.1-8b']);
    });

    it('sin modelo elegido no inventa una opción', () => {
      renderServer([server], '');

      expect(component.options().map(o => o.name)).toEqual(['llama-3.1-8b']);
    });

    it('nunca avisa de que falten tools', () => {
      const el = renderServer([{ name: 'x', capabilities: [] }], 'x');

      expect(component.lacksTools()).toBeFalse();
      expect(el.querySelector('[role="alert"]')).toBeNull();
    });

    it('sin lista de modelos deja escribir el nombre a mano', () => {
      const el = renderServer([], 'mi-modelo');
      const emitted: string[] = [];
      component.modelChange.subscribe(name => emitted.push(name));

      expect(component.manual()).toBeTrue();
      expect(el.querySelector('ion-input')).not.toBeNull();
      expect(el.querySelector('ion-select')).toBeNull();

      component.onManualChange(new CustomEvent('ionChange', { detail: { value: ' otro ' } }));

      expect(emitted).toEqual(['otro']);
    });

    it('con Ollama y sin modelos no hay entrada manual', () => {
      render([], 'qwen3:8b');

      expect(component.manual()).toBeFalse();
    });
  });
});
