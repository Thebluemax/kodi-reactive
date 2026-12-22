// ==========================================================================
// Assistant Domain Routes
// ==========================================================================
// Los repositorios (y con ellos el SDK de MCP, la librería de Ollama y el cliente OpenAI-compatible) se
// proveen aquí, en la propia ruta lazy: así no entran en el bundle principal.
// Este archivo NO se reexporta desde `index.ts`; se carga con `import()` desde
// `layout.routes.ts`.
// ==========================================================================

import { inject } from '@angular/core';
import { Routes } from '@angular/router';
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
import { AssistantPageComponent } from './components/assistant-page/assistant-page.component';

export const ASSISTANT_ROUTES: Routes = [
  {
    path: '',
    component: AssistantPageComponent,
    providers: [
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
    ]
  }
];
