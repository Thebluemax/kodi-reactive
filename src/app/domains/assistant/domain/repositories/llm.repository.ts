// ==========================================================================
// DOMAIN REPOSITORY - LLM (Interface/Contract)
// ==========================================================================
// El servidor de lenguaje (Ollama): conversar en streaming y saber qué modelos
// hay. Rechaza con `AssistantError` cuando no puede contactar o contesta mal.
// ==========================================================================

import { ChatChunk, ChatRequest } from '../entities/chat.entity';
import { LlmModel } from '../entities/llm-model.entity';

export abstract class LlmRepository {
  /**
   * Envía la conversación y devuelve la respuesta a medida que se genera.
   * Cancelar la `signal` corta la generación.
   */
  abstract chat(request: ChatRequest, signal?: AbortSignal): AsyncIterable<ChatChunk>;

  /** Los modelos instalados, con las capacidades que declaran. */
  abstract listModels(): Promise<LlmModel[]>;
}
