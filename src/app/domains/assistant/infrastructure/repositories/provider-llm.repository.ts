// ==========================================================================
// INFRASTRUCTURE - Provider LLM Repository
// ==========================================================================
// Delega en el repositorio del proveedor activo. El proveedor se lee en CADA
// operación, como el resto de ajustes: cambiarlo en Ajustes con el chat abierto
// surte efecto sin reconstruir nada.
// ==========================================================================

import { Injectable, inject } from '@angular/core';

import { AssistantConfigService } from '../../application/assistant-config.service';
import { ChatChunk, ChatRequest } from '../../domain/entities/chat.entity';
import { LlmModel } from '../../domain/entities/llm-model.entity';
import { LlmRepository } from '../../domain/repositories/llm.repository';
import { OllamaChatRepository } from './ollama-chat.repository';
import { OpenAiChatRepository } from './openai-chat.repository';

@Injectable()
export class ProviderLlmRepository extends LlmRepository {
  private readonly config = inject(AssistantConfigService);
  private readonly ollama = inject(OllamaChatRepository);
  private readonly openAi = inject(OpenAiChatRepository);

  chat(request: ChatRequest, signal?: AbortSignal): AsyncIterable<ChatChunk> {
    return this.active().chat(request, signal);
  }

  listModels(): Promise<LlmModel[]> {
    return this.active().listModels();
  }

  private active(): LlmRepository {
    return this.config.provider() === 'ollama' ? this.ollama : this.openAi;
  }
}
