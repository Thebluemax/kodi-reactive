// ==========================================================================
// PRESENTATION - Chat items
// ==========================================================================
// Convierte la conversación del dominio en lo que se pinta: mensajes del
// usuario, respuestas del modelo y, aparte, cada ejecución de tool con su
// nombre, sus argumentos y su resultado. Las llamadas de un mensaje del modelo
// se emparejan con los mensajes `tool` que las responden; una llamada sin
// resultado todavía está en curso (o esperando confirmación).
// ==========================================================================

import { Message } from '../domain/entities/message.entity';
import { ToolCall, ToolResult } from '../domain/entities/tool-result.entity';

export interface UserItem {
  readonly kind: 'user';
  readonly key: string;
  readonly text: string;
}

export interface AssistantItem {
  readonly kind: 'assistant';
  readonly key: string;
  readonly text: string;
  readonly thinking: string;
  /** `true` mientras es la respuesta que se está generando. */
  readonly streaming: boolean;
}

export interface ToolItem {
  readonly kind: 'tool';
  readonly key: string;
  readonly call: ToolCall;
  /** `null` mientras la tool no ha terminado. */
  readonly result: ToolResult | null;
  /** `true` si la llamada espera la decisión del usuario. */
  readonly awaitingApproval: boolean;
}

export type ChatItem = UserItem | AssistantItem | ToolItem;

export interface ChatItemsContext {
  /** Llamada que espera confirmación, si la hay. */
  readonly pendingCallId: string | null;
  /** `true` mientras el modelo está generando. */
  readonly generating: boolean;
}

export function toChatItems(
  messages: readonly Message[],
  context: ChatItemsContext
): ChatItem[] {
  const results = new Map<string, ToolResult>();
  for (const message of messages) {
    if (message.role === 'tool' && message.toolResult) {
      results.set(message.toolResult.callId, message.toolResult);
    }
  }

  const items: ChatItem[] = [];
  messages.forEach((message, index) => {
    switch (message.role) {
      case 'user':
        items.push({ kind: 'user', key: `m${index}`, text: message.content });
        break;

      case 'assistant': {
        const isLast = index === messages.length - 1;
        const streaming = context.generating && isLast;
        const thinking = message.thinking ?? '';
        // Una respuesta que solo pide tools y no dice nada no deja una burbuja vacía.
        if (message.content || thinking || streaming) {
          items.push({
            kind: 'assistant',
            key: `m${index}`,
            text: message.content,
            thinking,
            streaming
          });
        }
        for (const call of message.toolCalls ?? []) {
          items.push({
            kind: 'tool',
            key: call.id,
            call,
            result: results.get(call.id) ?? null,
            awaitingApproval: call.id === context.pendingCallId
          });
        }
        break;
      }

      // `system` no se muestra; `tool` ya se emparejó con su llamada.
      default:
        break;
    }
  });

  return items;
}
