// ==========================================================================
// TESTING - Facade falsa del asistente
// ==========================================================================
// Expone las mismas signals que `AssistantFacade`, escribibles desde el test, y
// registra las llamadas. Los componentes se prueban sin repositorios.
// ==========================================================================

import { computed, signal } from '@angular/core';

import { AssistantStatus } from '../../application/assistant.facade';
import { MissingSetting } from '../../application/assistant-config.service';
import { AssistantError } from '../../domain/entities/assistant-error.entity';
import { Message } from '../../domain/entities/message.entity';
import { ToolCall } from '../../domain/entities/tool-result.entity';

export class FakeAssistantFacade {
  readonly messages = signal<readonly Message[]>([]);
  readonly status = signal<AssistantStatus>('idle');
  readonly error = signal<AssistantError | null>(null);
  readonly pendingApproval = signal<ToolCall | null>(null);
  readonly missing = signal<readonly MissingSetting[]>([]);

  readonly configured = computed(() => this.missing().length === 0);
  readonly busy = computed(
    () => this.status() === 'generating' || this.status() === 'awaiting-approval'
  );

  readonly sent: string[] = [];
  cancels = 0;
  newConversations = 0;
  closes = 0;

  async send(text: string): Promise<void> {
    this.sent.push(text);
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
