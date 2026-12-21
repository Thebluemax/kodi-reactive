// ==========================================================================
// PRESENTATION - Assistant Settings (sección de la página de Ajustes)
// ==========================================================================
// Proveedor del modelo, su URL (y API key si es OpenAI-compatible), URL del
// servidor MCP y token. La página de Ajustes está en el
// bundle principal: esta sección solo depende de la configuración, nunca de los
// repositorios (ni, por tanto, del SDK de MCP ni de la librería de Ollama).
// El token va en un campo de contraseña y no se muestra en claro.
// ==========================================================================

import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import {
  IonIcon,
  IonInput,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  IonNote,
  IonSelect,
  IonSelectOption
} from '@ionic/angular/standalone';

import { AssistantConfigService } from '../../../application/assistant-config.service';
import { LlmProvider, isLlmProvider } from '../../../domain/rules/llm-provider';

@Component({
  selector: 'app-assistant-settings',
  standalone: true,
  imports: [IonList, IonListHeader, IonItem, IonLabel, IonIcon, IonInput, IonNote, IonSelect, IonSelectOption],
  templateUrl: './assistant-settings.component.html',
  styleUrl: './assistant-settings.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AssistantSettingsComponent {
  readonly config = inject(AssistantConfigService);

  onProviderChange(event: CustomEvent): void {
    const provider: unknown = event.detail.value;
    if (isLlmProvider(provider) && provider !== this.config.provider()) {
      this.config.setProvider(provider as LlmProvider);
    }
  }

  onOpenAiUrlChange(event: CustomEvent): void {
    this.config.setOpenAiUrl((event.detail.value as string) ?? '');
  }

  onOpenAiKeyChange(event: CustomEvent): void {
    this.config.setOpenAiKey((event.detail.value as string) ?? '');
  }

  onOllamaUrlChange(event: CustomEvent): void {
    this.config.setOllamaUrl((event.detail.value as string) ?? '');
  }

  onMcpUrlChange(event: CustomEvent): void {
    this.config.setMcpUrl((event.detail.value as string) ?? '');
  }

  onMcpTokenChange(event: CustomEvent): void {
    this.config.setMcpToken((event.detail.value as string) ?? '');
  }
}
