// ==========================================================================
// APPLICATION - Assistant Facade
// ==========================================================================
// Estado del chat para la presentación, en signals: la conversación (con la
// respuesta en curso), el estado del turno, la confirmación pendiente, los
// grupos activos y los modelos. La conversación es efímera: vive en memoria y
// «nueva conversación» la vacía.
// ==========================================================================

import { Injectable, computed, inject, signal } from '@angular/core';

import { AssistantError } from '../domain/entities/assistant-error.entity';
import { LlmModel, supportsTools } from '../domain/entities/llm-model.entity';
import { Message, MessageFactory } from '../domain/entities/message.entity';
import { ToolCall } from '../domain/entities/tool-result.entity';
import { LlmRepository } from '../domain/repositories/llm.repository';
import { ToolsRepository } from '../domain/repositories/tools.repository';
import { ToolGroupId } from '../domain/rules/tool-groups';
import { AssistantConfigService } from './assistant-config.service';
import { SendMessageUseCase } from './use-cases/send-message.use-case';

/** Estado del turno: `error` solo hasta que se envía otro mensaje. */
export type AssistantStatus = 'idle' | 'generating' | 'awaiting-approval' | 'error';

@Injectable()
export class AssistantFacade {
  private readonly config = inject(AssistantConfigService);
  private readonly llm = inject(LlmRepository);
  private readonly tools = inject(ToolsRepository);
  private readonly sendMessage = inject(SendMessageUseCase);

  private readonly _messages = signal<readonly Message[]>([]);
  private readonly _status = signal<AssistantStatus>('idle');
  private readonly _error = signal<AssistantError | null>(null);
  private readonly _warning = signal<AssistantError | null>(null);
  private readonly _pendingApproval = signal<ToolCall | null>(null);
  private readonly _models = signal<readonly LlmModel[]>([]);
  /** Proveedor al que pertenece la lista de modelos guardada: otro proveedor, otra lista. */
  private modelsProvider = this.config.provider();

  private abortController: AbortController | null = null;
  private resolveApproval: ((approved: boolean) => void) | null = null;

  readonly messages = this._messages.asReadonly();
  readonly status = this._status.asReadonly();
  readonly error = this._error.asReadonly();
  /** Fallo que no cortó el turno (p. ej. el MCP caído). */
  readonly warning = this._warning.asReadonly();
  readonly pendingApproval = this._pendingApproval.asReadonly();
  readonly models = this._models.asReadonly();

  readonly activeGroups = this.config.activeGroups;
  /** Nombre del modelo elegido en la configuración (esté o no instalado). */
  readonly modelName = this.config.model;
  readonly provider = this.config.provider;
  readonly configured = this.config.configured;
  readonly missing = this.config.missing;
  readonly busy = computed(
    () => this._status() === 'generating' || this._status() === 'awaiting-approval'
  );

  /** El modelo elegido tal como lo declara Ollama; `null` si aún no se conocen los modelos. */
  readonly selectedModel = computed<LlmModel | null>(() => {
    const name = this.config.model();
    return this._models().find(model => model.name === name) ?? null;
  });

  /** `true` si el modelo elegido está listado y no declara soporte de tools. */
  readonly modelLacksTools = computed(() => {
    const model = this.selectedModel();
    return model !== null && !supportsTools(model);
  });

  // ── Conversación ─────────────────────────────────────────────────────────

  async send(text: string): Promise<void> {
    const content = text.trim();
    if (!content || this.busy() || !this.config.configured()) {
      return;
    }

    this._error.set(null);
    this._warning.set(null);
    this._status.set('generating');
    const controller = new AbortController();
    this.abortController = controller;

    const history = [...this._messages(), MessageFactory.user(content)];
    this._messages.set(history);

    try {
      const model = await this.resolveModel();
      const tools = await this.tools.listTools();
      this._warning.set(this.tools.takeWarning());
      if (controller.signal.aborted) {
        return;
      }

      const result = await this.sendMessage.execute(
        { model, history, tools, activeGroups: this.config.activeGroups() },
        {
          onMessages: messages => this._messages.set(messages),
          requestApproval: call => this.askApproval(call)
        },
        controller.signal
      );

      this._messages.set(result.messages);
      this.finish(result.error ?? null);
    } catch (error) {
      if (error instanceof AssistantError) {
        this.finish(error);
      } else {
        this.finish(null);
        throw error;
      }
    } finally {
      if (this.abortController === controller) {
        this.abortController = null;
      }
    }
  }

  /** Interrumpe el turno en curso; lo ya recibido se conserva. */
  cancel(): void {
    this.abortController?.abort();
    this.settleApproval(false);
  }

  approve(): void {
    this.settleApproval(true);
  }

  reject(): void {
    this.settleApproval(false);
  }

  /** Descarta el contexto anterior. */
  newConversation(): void {
    this.cancel();
    this._messages.set([]);
    this._error.set(null);
    this._warning.set(null);
    this._status.set('idle');
  }

  // ── Modelos y grupos ─────────────────────────────────────────────────────

  async loadModels(): Promise<void> {
    try {
      await this.loadModelsOrThrow();
    } catch (error) {
      // Un servidor sin lista de modelos no impide chatear: el nombre se escribe a mano.
      if (error instanceof AssistantError && this.config.provider() === 'openai-compatible') {
        this._models.set([]);
        return;
      }
      if (error instanceof AssistantError) {
        this._error.set(error);
        this._status.set('error');
        return;
      }
      throw error;
    }
  }

  selectModel(name: string): void {
    this.config.setModel(name);
  }

  toggleGroup(id: ToolGroupId): void {
    this.config.toggleGroup(id);
  }

  /** Libera la sesión con el servidor MCP al salir del chat. */
  async close(): Promise<void> {
    this.cancel();
    await this.tools.close();
  }

  // ── Privado ──────────────────────────────────────────────────────────────

  private async resolveModel(): Promise<LlmModel> {
    const name = this.config.model();
    if (!name) {
      throw new AssistantError(
        'openai-error',
        'No hay modelo elegido. Abre las opciones del chat y elige uno.'
      );
    }
    if (!this._models().length || this.modelsProvider !== this.config.provider()) {
      try {
        await this.loadModelsOrThrow();
      } catch (error) {
        // Sin lista de un servidor OpenAI-compatible se prueba el modelo escrito a mano.
        if (!(error instanceof AssistantError) || this.config.provider() !== 'openai-compatible') {
          throw error;
        }
        this._models.set([]);
      }
    }
    // Un modelo que el proveedor no lista se prueba igualmente, sin soporte de tools declarado.
    return this._models().find(model => model.name === name) ?? { name, capabilities: [] };
  }

  private async loadModelsOrThrow(): Promise<void> {
    const provider = this.config.provider();
    this._models.set(await this.llm.listModels());
    this.modelsProvider = provider;
  }

  private askApproval(call: ToolCall): Promise<boolean> {
    return new Promise<boolean>(resolve => {
      this.resolveApproval = resolve;
      this._pendingApproval.set(call);
      this._status.set('awaiting-approval');
    });
  }

  private settleApproval(approved: boolean): void {
    const resolve = this.resolveApproval;
    this.resolveApproval = null;
    this._pendingApproval.set(null);
    if (resolve) {
      this._status.set('generating');
      resolve(approved);
    }
  }

  private finish(error: AssistantError | null): void {
    this.resolveApproval = null;
    this._pendingApproval.set(null);
    this._error.set(error);
    this._status.set(error ? 'error' : 'idle');
  }
}
