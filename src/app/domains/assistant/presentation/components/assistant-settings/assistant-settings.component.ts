// ==========================================================================
// PRESENTATION - Assistant Settings (sección de la página de Ajustes)
// ==========================================================================
// URL de Ollama, URL del servidor MCP y token. La página de Ajustes está en el
// bundle principal: esta sección solo depende de la configuración, nunca de los
// repositorios (ni, por tanto, del SDK de MCP ni de la librería de Ollama).
// El token va en un campo de contraseña y no se muestra en claro.
// ==========================================================================

import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { IonIcon, IonInput, IonItem, IonLabel, IonList, IonListHeader } from '@ionic/angular/standalone';

import { AssistantConfigService } from '../../../application/assistant-config.service';

@Component({
  selector: 'app-assistant-settings',
  standalone: true,
  imports: [IonList, IonListHeader, IonItem, IonLabel, IonIcon, IonInput],
  templateUrl: './assistant-settings.component.html',
  styleUrl: './assistant-settings.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AssistantSettingsComponent {
  readonly config = inject(AssistantConfigService);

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
