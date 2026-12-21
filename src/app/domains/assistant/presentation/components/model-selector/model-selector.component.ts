// ==========================================================================
// PRESENTATION - Model Selector
// ==========================================================================
// Lista los modelos del proveedor. Con Ollama indica cuáles declaran soporte de
// tools y avisa si el elegido no lo declara (no podrá ejecutar acciones); un
// servidor OpenAI-compatible no declara capacidades, así que no se indican. Si no
// hay lista (muchos proxies no exponen `/models`), el nombre se escribe a mano.
// Solo pinta: no conoce la facade.
// ==========================================================================

import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { IonInput, IonNote, IonSelect, IonSelectOption } from '@ionic/angular/standalone';

import { LlmModel, supportsTools } from '../../../domain/entities/llm-model.entity';

interface ModelOption {
  readonly name: string;
  readonly label: string;
}

@Component({
  selector: 'app-model-selector',
  standalone: true,
  imports: [IonSelect, IonSelectOption, IonNote, IonInput],
  templateUrl: './model-selector.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ModelSelectorComponent {
  /** Modelos instalados; vacío mientras no se conocen. */
  readonly models = input<readonly LlmModel[]>([]);
  /** Nombre del modelo elegido, esté o no instalado. */
  readonly selected = input.required<string>();

  /** `false` con un proveedor que no declara capacidades: no se indica «con/sin tools». */
  readonly showCapabilities = input(true);

  readonly modelChange = output<string>();

  readonly options = computed<ModelOption[]>(() => {
    const showCapabilities = this.showCapabilities();
    const options = this.models().map(model => ({
      name: model.name,
      label: showCapabilities
        ? `${model.name} · ${supportsTools(model) ? 'con tools' : 'sin tools'}`
        : model.name
    }));
    const selected = this.selected();
    // Sin modelo elegido no hay nada que conservar: el selector queda en blanco.
    // El configurado que el servidor no lista se conserva para que el selector lo muestre.
    return !selected || options.some(option => option.name === selected)
      ? options
      : [{ name: selected, label: `${selected} · no instalado` }, ...options];
  });

  /** Sin lista de modelos de un proveedor sin capacidades, el nombre se escribe a mano. */
  readonly manual = computed(() => !this.showCapabilities() && this.models().length === 0);

  /** `true` si el modelo elegido está listado y no declara soporte de tools. */
  readonly lacksTools = computed(() => {
    const model = this.models().find(candidate => candidate.name === this.selected());
    return this.showCapabilities() && model !== undefined && !supportsTools(model);
  });

  onManualChange(event: CustomEvent): void {
    const name = ((event.detail.value as string | undefined) ?? '').trim();
    if (name && name !== this.selected()) {
      this.modelChange.emit(name);
    }
  }

  onChange(event: CustomEvent): void {
    const name = event.detail.value as string | undefined;
    if (name && name !== this.selected()) {
      this.modelChange.emit(name);
    }
  }
}
