// ==========================================================================
// Assistant Domain Providers
// ==========================================================================
// Los repositorios (y con ellos el SDK de MCP, la librería de Ollama y el
// cliente OpenAI-compatible). Este archivo NO se reexporta desde `index.ts`:
// solo lo carga el anfitrión, que llega siempre por carga diferida.
// ==========================================================================

import { Provider, inject } from '@angular/core';
import { AssistantConfigService } from '../application/assistant-config.service';
import { AssistantFacade } from '../application/assistant.facade';
import { SendMessageUseCase } from '../application/use-cases/send-message.use-case';
import { LlmRepository } from '../domain/repositories/llm.repository';
import { ToolsRepository } from '../domain/repositories/tools.repository';
import { MCP_SETTINGS, OLLAMA_SETTINGS, OPENAI_SETTINGS } from '../infrastructure/assistant-connection.tokens';
import { CompositeToolsRepository } from '../infrastructure/repositories/composite-tools.repository';
import { McpToolsRepository } from '../infrastructure/repositories/mcp-tools.repository';
import { NativeToolsRepository } from '../infrastructure/repositories/native-tools.repository';
import { OllamaChatRepository } from '../infrastructure/repositories/ollama-chat.repository';
import { OpenAiChatRepository } from '../infrastructure/repositories/openai-chat.repository';
import { ProviderLlmRepository } from '../infrastructure/repositories/provider-llm.repository';

export const ASSISTANT_PROVIDERS: Provider[] = [
  {
    provide: OLLAMA_SETTINGS,
    useFactory: () => {
      const config = inject(AssistantConfigService);
      return () => config.ollamaSettings();
    }
  },
  {
    provide: OPENAI_SETTINGS,
    useFactory: () => {
      const config = inject(AssistantConfigService);
      return () => config.openAiSettings();
    }
  },
  {
    provide: MCP_SETTINGS,
    useFactory: () => {
      const config = inject(AssistantConfigService);
      return () => config.mcpSettings();
    }
  },
  OllamaChatRepository,
  OpenAiChatRepository,
  { provide: LlmRepository, useClass: ProviderLlmRepository },
  NativeToolsRepository,
  McpToolsRepository,
  { provide: ToolsRepository, useClass: CompositeToolsRepository },
  SendMessageUseCase,
  AssistantFacade
];
