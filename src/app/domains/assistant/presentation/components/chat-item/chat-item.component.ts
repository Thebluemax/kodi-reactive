// ==========================================================================
// PRESENTATION - Chat Item
// ==========================================================================
// Un elemento de la conversación: mensaje del usuario, respuesta del modelo
// (con el razonamiento plegado) o ejecución de una tool con su nombre, sus
// argumentos y su resultado. Solo pinta: no conoce la facade.
// ==========================================================================

import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { IonButton, IonIcon } from '@ionic/angular/standalone';

import { AssistantItem, ChatItem, ToolItem, UserItem } from '../../chat-items';
import { parseInline } from '../../inline-markdown';

@Component({
  selector: 'app-chat-item',
  standalone: true,
  imports: [IonButton, IonIcon],
  templateUrl: './chat-item.component.html',
  styleUrl: './chat-item.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ChatItemComponent {
  readonly item = input.required<ChatItem>();

  /** El usuario acepta la acción sensible que espera confirmación. */
  readonly approve = output<void>();
  /** El usuario rechaza la acción sensible que espera confirmación. */
  readonly reject = output<void>();

  readonly user = computed(() => this.narrow<UserItem>('user'));
  readonly assistant = computed(() => this.narrow<AssistantItem>('assistant'));
  readonly tool = computed(() => this.narrow<ToolItem>('tool'));

  /** Texto de la respuesta con su formato en línea (negrita, cursiva, código). */
  readonly segments = computed(() => parseInline(this.assistant()?.text ?? ''));

  /** Argumentos de la tool, o cadena vacía si no lleva ninguno. */
  readonly args = computed(() => {
    const call = this.tool()?.call;
    return call && Object.keys(call.arguments).length
      ? JSON.stringify(call.arguments, null, 2)
      : '';
  });

  /** Estado de la ejecución, para el texto y el estilo. */
  readonly toolState = computed<'awaiting' | 'running' | 'ok' | 'error' | 'rejected' | 'unavailable'>(
    () => {
      const tool = this.tool();
      if (!tool) {
        return 'running';
      }
      if (tool.result) {
        return tool.result.outcome;
      }
      return tool.awaitingApproval ? 'awaiting' : 'running';
    }
  );

  readonly toolStateLabel = computed(() => {
    switch (this.toolState()) {
      case 'awaiting':
        return 'Esperando confirmación';
      case 'running':
        return 'Ejecutando…';
      case 'ok':
        return 'Hecho';
      case 'error':
        return 'Ha fallado';
      case 'rejected':
        return 'Rechazada';
      case 'unavailable':
        return 'No disponible';
    }
  });

  private narrow<T extends ChatItem>(kind: T['kind']): T | null {
    const item = this.item();
    return item.kind === kind ? (item as T) : null;
  }
}
