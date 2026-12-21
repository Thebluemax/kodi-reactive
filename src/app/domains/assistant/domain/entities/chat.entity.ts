// ==========================================================================
// DOMAIN ENTITY - Chat Request / Chat Chunk
// ==========================================================================
// Lo que se envía al modelo y los fragmentos que devuelve mientras genera.
// ==========================================================================

import { LlmModel } from './llm-model.entity';
import { Message } from './message.entity';
import { ToolCall } from './tool-result.entity';
import { ToolInfo } from './tool-info.entity';

export interface ChatRequest {
  readonly model: LlmModel;
  readonly messages: readonly Message[];
  /** Tools que se ofrecen al modelo; vacío = ninguna. */
  readonly tools: readonly ToolInfo[];
  /** Tamaño de la ventana de contexto que se pide al servidor. */
  readonly contextLength: number;
  /** Tokens máximos que puede generar el modelo en una respuesta. */
  readonly maxTokens: number;
}

/**
 * Fragmento de una respuesta en streaming. Cada fragmento trae solo lo nuevo:
 * un trozo de respuesta, un trozo de razonamiento y/o las tools que pide.
 */
export interface ChatChunk {
  readonly content?: string;
  readonly thinking?: string;
  readonly toolCalls?: readonly Omit<ToolCall, 'id'>[];
}
