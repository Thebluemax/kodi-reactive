// ==========================================================================
// PRESENTATION - Assistant Page (container)
// ==========================================================================
// La página del chat. Sin configurar, dice qué falta y NO intenta conectar. Con
// la configuración completa muestra la conversación, los errores de conexión
// con su pista y la caja de entrada, con interrumpir y nueva conversación.
//
// La facade la provee la ruta (junto a los repositorios); aquí solo se inyecta,
// de modo que la presentación no conoce la infraestructura. Al salir de la
// página se cierra la sesión con el servidor MCP, si la hay.
// ==========================================================================

import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
  computed,
  effect,
  inject,
  signal,
  viewChild
} from '@angular/core';
import { Router } from '@angular/router';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonFooter,
  IonHeader,
  IonIcon,
  IonTextarea,
  IonTitle,
  IonToolbar
} from '@ionic/angular/standalone';

import { MissingSetting } from '../../../application/assistant-config.service';
import { AssistantFacade } from '../../../application/assistant.facade';
import { toChatItems } from '../../chat-items';
import { describeAssistantError } from '../../describe-error';
import { ChatItemComponent } from '../chat-item/chat-item.component';
import { ModelSelectorComponent } from '../model-selector/model-selector.component';
import { ToolGroupsComponent } from '../tool-groups/tool-groups.component';

const MISSING_LABELS: Record<MissingSetting, string> = {
  'ollama-url': 'la URL de Ollama',
  'openai-url': 'la URL base del servidor OpenAI-compatible'
};

@Component({
  selector: 'app-assistant-page',
  standalone: true,
  imports: [
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonIcon,
    IonContent,
    IonFooter,
    IonTextarea,
    ChatItemComponent,
    ModelSelectorComponent,
    ToolGroupsComponent
  ],
  templateUrl: './assistant-page.component.html',
  styleUrl: './assistant-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AssistantPageComponent implements OnInit, OnDestroy {
  readonly facade = inject(AssistantFacade);
  private readonly router = inject(Router);
  private readonly content = viewChild(IonContent);

  readonly draft = signal('');
  /** Panel de modelo y grupos de tools. */
  readonly optionsOpen = signal(false);

  readonly items = computed(() =>
    toChatItems(this.facade.messages(), {
      pendingCallId: this.facade.pendingApproval()?.id ?? null,
      generating: this.facade.status() === 'generating'
    })
  );

  readonly errorView = computed(() => {
    const error = this.facade.error();
    return error ? describeAssistantError(error) : null;
  });

  readonly warningView = computed(() => {
    const warning = this.facade.warning();
    return warning ? describeAssistantError(warning) : null;
  });

  /** Lo que falta por configurar, en texto: «la URL de Ollama». */
  readonly missingText = computed(() => {
    const labels = this.facade.missing().map(setting => MISSING_LABELS[setting]);
    return labels.length > 1
      ? `${labels.slice(0, -1).join(', ')} y ${labels[labels.length - 1]}`
      : (labels[0] ?? '');
  });

  readonly canSend = computed(
    () => this.facade.configured() && !this.facade.busy() && this.draft().trim().length > 0
  );

  /** Mientras genera sin haber soltado nada aún, se indica que está pensando. */
  readonly thinking = computed(() => {
    if (this.facade.status() !== 'generating') {
      return false;
    }
    const items = this.items();
    return items.length === 0 || items[items.length - 1].kind === 'user';
  });

  constructor() {
    // La conversación crece hacia abajo: se sigue lo último que llega.
    effect(() => {
      this.items();
      this.facade.status();
      queueMicrotask(() => void this.content()?.scrollToBottom(120));
    });
  }

  ngOnInit(): void {
    // Sin configurar no se conecta: la lista de modelos espera a tener las URL.
    if (this.facade.configured()) {
      void this.facade.loadModels();
    }
  }

  ngOnDestroy(): void {
    void this.facade.close();
  }

  onDraftInput(event: CustomEvent): void {
    this.draft.set((event.detail.value as string) ?? '');
  }

  onEnter(event: Event): void {
    // Intro envía; Mayús+Intro inserta un salto de línea.
    if ((event as KeyboardEvent).shiftKey) {
      return;
    }
    event.preventDefault();
    void this.onSend();
  }

  async onSend(): Promise<void> {
    if (!this.canSend()) {
      return;
    }
    const text = this.draft();
    this.draft.set('');
    await this.facade.send(text);
  }

  onCancel(): void {
    this.facade.cancel();
  }

  onToggleOptions(): void {
    this.optionsOpen.update(open => !open);
  }

  onNewConversation(): void {
    this.facade.newConversation();
  }

  onOpenSettings(): void {
    void this.router.navigateByUrl('/settings');
  }
}
