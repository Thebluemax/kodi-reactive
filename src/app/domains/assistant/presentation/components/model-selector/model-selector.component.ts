// ==========================================================================
// PRESENTATION - Model Selector
// ==========================================================================
// Lista los modelos instalados en Ollama indicando cuáles declaran soporte de
// tools, y avisa si el elegido no lo declara (no podrá ejecutar acciones).
// Solo pinta: no conoce la facade.
// ==========================================================================

import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { IonNote, IonSelect, IonSelectOption } from '@ionic/angular/standalone';

import { LlmModel, supportsTools } from '../../../domain/entities/llm-model.entity';

interface ModelOption {
  readonly name: string;
  readonly label: string;
}

@Component({
  selector: 'app-model-selector',
  standalone: true,
  imports: [IonSelect, IonSelectOption, IonNote],
  templateUrl: './model-selector.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ModelSelectorComponent {
  /** Modelos instalados; vacío mientras no se conocen. */
  readonly models = input<readonly LlmModel[]>([]);
  /** Nombre del modelo elegido, esté o no instalado. */
  readonly selected = input.required<string>();

  readonly modelChange = output<string>();

  readonly options = computed<ModelOption[]>(() => {
    const options = this.models().map(model => ({
      name: model.name,
      label: `${model.name} · ${supportsTools(model) ? 'con tools' : 'sin tools'}`
    }));
    const selected = this.selected();
    // El modelo configurado que Ollama no lista se conserva para que el selector lo muestre.
    return options.some(option => option.name === selected)
      ? options
      : [{ name: selected, label: `${selected} · no instalado` }, ...options];
  });

  /** `true` si el modelo elegido está listado y no declara soporte de tools. */
  readonly lacksTools = computed(() => {
    const model = this.models().find(candidate => candidate.name === this.selected());
    return model !== undefined && !supportsTools(model);
  });

  onChange(event: CustomEvent): void {
    const name = event.detail.value as string | undefined;
    if (name && name !== this.selected()) {
      this.modelChange.emit(name);
    }
  }
}
