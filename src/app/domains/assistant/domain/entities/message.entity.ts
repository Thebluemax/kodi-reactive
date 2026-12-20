// ==========================================================================
// DOMAIN ENTITY - Message
// ==========================================================================
// Un mensaje de la conversación con el modelo. Los mensajes de rol `tool`
// llevan el resultado de una tool; los de rol `assistant` pueden llevar el
// razonamiento del modelo (aparte de la respuesta) y las tools que pide.
// ==========================================================================

import { ToolCall, ToolResult } from './tool-result.entity';

export type MessageRole = 'system' | 'user' | 'assistant' | 'tool';

export interface Message {
  readonly role: MessageRole;
  readonly content: string;
  /** Razonamiento del modelo, separado de la respuesta (solo `assistant`). */
  readonly thinking?: string;
  /** Tools que el modelo pide ejecutar (solo `assistant`). */
  readonly toolCalls?: readonly ToolCall[];
  /** Resultado al que responde este mensaje (solo `tool`). */
  readonly toolResult?: ToolResult;
}

export class MessageFactory {
  static system(content: string): Message {
    return { role: 'system', content };
  }

  static user(content: string): Message {
    return { role: 'user', content };
  }

  static assistant(
    content: string,
    extras: { thinking?: string; toolCalls?: readonly ToolCall[] } = {}
  ): Message {
    return {
      role: 'assistant',
      content,
      ...(extras.thinking ? { thinking: extras.thinking } : {}),
      ...(extras.toolCalls?.length ? { toolCalls: extras.toolCalls } : {})
    };
  }

  /** Mensaje que entrega al modelo el resultado de una tool. */
  static tool(result: ToolResult): Message {
    return { role: 'tool', content: result.content, toolResult: result };
  }
}
