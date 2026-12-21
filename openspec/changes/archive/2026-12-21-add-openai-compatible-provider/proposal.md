# Proposal

## Why

El asistente solo habla con Ollama. Quien ya tiene otro servidor de modelos (LM Studio, llama.cpp, vLLM, LiteLLM, OpenRouter, o un proxy delante de Claude u OpenAI) no puede usarlo sin ejecutar además un Ollama. La API de Chat Completions de OpenAI es el dialecto común de casi todos ellos, así que un solo proveedor «OpenAI-compatible» abre la puerta a todos. El dominio ya lo permite: `LlmRepository` es un puerto y solo `OllamaChatRepository` conoce Ollama.

## What Changes

- Nuevo `OpenAiChatRepository` que implementa `LlmRepository` con `fetch` y SSE contra `{baseUrl}/chat/completions` (streaming) y `{baseUrl}/models` (lista de modelos). Sin SDK nuevo.
- Mapeo de mensajes, tools (function calling) y llamadas a tools del dominio al formato OpenAI y de vuelta a `ChatChunk`, incluyendo el ensamblado de los argumentos de tool que llegan troceados.
- Razonamiento opcional: se lee `reasoning_content` / `reasoning` del delta si el servidor lo emite; no se le pide a ningún modelo que razone.
- Ajustes nuevos: proveedor (`ollama` | `openai-compatible`), URL base y API key opcional, con un modelo recordado por proveedor.
- Un `LlmRepository` que delega en el proveedor activo, leído en cada operación (como ya se leen los ajustes), para que cambiar de proveedor con el chat abierto surta efecto.
- Clasificación de errores del proveedor OpenAI-compatible (red/CORS, 401, 404, 429, 5xx) y sus textos en la presentación.
- Aviso en Ajustes de que la API key queda guardada en el navegador y se envía solo al servidor configurado.
- Sin cambios en `ToolCall`/`ToolResult`: su `id` propio de la app sirve como `tool_call_id`.

## Capabilities

### New Capabilities

### Modified Capabilities
- `assistant-chat`: la conversación, la configuración, la elección de modelo y los errores dejan de ser exclusivos de Ollama y admiten un servidor OpenAI-compatible.

## Impact

- Código: `src/app/domains/assistant/` — nuevo `infrastructure/repositories/openai-chat.repository.ts` y `provider-llm.repository.ts`; cambios en `assistant-config.service.ts`, `assistant-connection.tokens.ts`, `assistant-error-classifier.ts`, `assistant-error.entity.ts`, `assistant.routes.ts`, `describe-error.ts`, `assistant-settings` y `model-selector`.
- Dependencias: ninguna nueva.
- Seguridad: la API key vive en `localStorage`, igual que el token MCP. Un servidor remoto exige CORS; la mayoría de APIs comerciales no lo permiten desde un navegador y requieren un proxy propio.
- Sin cambios en el servidor MCP ni en otros dominios.
