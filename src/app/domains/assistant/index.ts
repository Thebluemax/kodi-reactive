// ==========================================================================
// Assistant Domain - Public API
// ==========================================================================
// OJO: este barrel NO reexporta la infraestructura. La página de Ajustes está en
// el bundle principal e importa de aquí; si arrastrara el cliente MCP o el de
// Ollama, el SDK acabaría en la carga inicial de la app (ver el diseño de
// `add-assistant-chat`, decisión 9).
// ==========================================================================

// Application - solo la configuración: la página de Ajustes está en el bundle
// principal. La facade y el caso de uso se proveen desde la ruta lazy.
export { AssistantConfigService, MissingSetting } from './application/assistant-config.service';

// Presentation - solo la sección de Ajustes (depende de la configuración, no del SDK).
export { AssistantSettingsComponent } from './presentation/components/assistant-settings/assistant-settings.component';

// Domain - Entities
export { AssistantError, AssistantErrorKind } from './domain/entities/assistant-error.entity';
export { ChatChunk, ChatRequest } from './domain/entities/chat.entity';
export { LlmModel, supportsTools, supportsThinking } from './domain/entities/llm-model.entity';
export { Message, MessageFactory, MessageRole } from './domain/entities/message.entity';
export { ToolInfo } from './domain/entities/tool-info.entity';
export {
  ToolCall,
  ToolExecution,
  ToolOutcome,
  ToolResult,
  ToolResultFactory
} from './domain/entities/tool-result.entity';

// Domain - Repositories (interfaces)
export { LlmRepository } from './domain/repositories/llm.repository';
export { ToolsRepository } from './domain/repositories/tools.repository';

// Domain - Rules
export {
  CONTEXT_LENGTH,
  DEFAULT_MODEL,
  MAX_RESPONSE_TOKENS,
  MAX_RESULT_CHARS,
  MAX_TOOL_ROUNDS
} from './domain/rules/assistant-limits';
export { LimitedResult, TRUNCATION_MARKER, limitResult } from './domain/rules/result-limit';
export { isSensitive, isSensitiveGroup } from './domain/rules/sensitive-tools';
export { SYSTEM_PROMPT } from './domain/rules/system-prompt';
export {
  DEFAULT_ACTIVE_GROUPS,
  TOOL_GROUPS,
  ToolGroup,
  ToolGroupId,
  groupOf,
  isOffered,
  offeredTools
} from './domain/rules/tool-groups';
