// ==========================================================================
// TESTING - Facade falsa del asistente
// ==========================================================================
// Expone las mismas signals que `AssistantFacade`, escribibles desde el test, y
// registra las llamadas. Los componentes se prueban sin repositorios.
// ==========================================================================

import { computed, signal } from '@angular/core';

import { AssistantStatus } from '../../application/assistant.facade';
import { MissingSetting } from '../../application/assistant-config.service';
import { LlmModel } from '../../domain/entities/llm-model.entity';
import { LlmProvider } from '../../domain/rules/llm-provider';
import { ToolGroupId } from '../../domain/rules/tool-groups';
import { AssistantError } from '../../domain/entities/assistant-error.entity';
import { Message } from '../../domain/entities/message.entity';
import { ToolCall } from '../../domain/entities/tool-result.entity';

export class FakeAssistantFacade {
  readonly messages = signal<readonly Message[]>([]);
  readonly status = signal<AssistantStatus>('idle');
  readonly error = signal<AssistantError | null>(null);
  readonly warning = signal<AssistantError | null>(null);
  readonly pendingApproval = signal<ToolCall | null>(null);
  readonly missing = signal<readonly MissingSetting[]>([]);
  readonly models = signal<readonly LlmModel[]>([]);
  readonly provider = signal<LlmProvider>('ollama');
  readonly modelName = signal('qwen3:8b');
  readonly activeGroups = signal<readonly ToolGroupId[]>(['playback', 'library', 'queue']);

  readonly configured = computed(() => this.missing().length === 0);
  readonly busy = computed(
    () => this.status() === 'generating' || this.status() === 'awaiting-approval'
  );

  readonly sent: string[] = [];
  readonly selectedModels: string[] = [];
  readonly toggledGroups: ToolGroupId[] = [];
  approvals = 0;
  rejections = 0;
  modelLoads = 0;
  cancels = 0;
  newConversations = 0;
  closes = 0;

  async send(text: string): Promise<void> {
    this.sent.push(text);
  }

  approve(): void {
    this.approvals += 1;
  }

  reject(): void {
    this.rejections += 1;
  }

  async loadModels(): Promise<void> {
    this.modelLoads += 1;
  }

  selectModel(name: string): void {
    this.selectedModels.push(name);
  }

  toggleGroup(id: ToolGroupId): void {
    this.toggledGroups.push(id);
  }

  cancel(): void {
    this.cancels += 1;
  }

  newConversation(): void {
    this.newConversations += 1;
  }

  async close(): Promise<void> {
    this.closes += 1;
  }
}
