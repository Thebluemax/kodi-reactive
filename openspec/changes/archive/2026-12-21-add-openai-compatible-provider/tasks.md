## 1. Dominio y ajustes

- [x] 1.1 Añadir `openai-unreachable`, `openai-unauthorized` y `openai-error` a `AssistantErrorKind` (`domain/entities/assistant-error.entity.ts`)
- [x] 1.2 Definir `LlmProvider = 'ollama' | 'openai-compatible'` y la regla de modelo por defecto por proveedor (`domain/rules/`)
- [x] 1.3 `AssistantConfigService`: señales `provider`, `openAiUrl`, `openAiKey`, modelo por proveedor, `openAiSettings`, setters y claves de `localStorage`
- [x] 1.4 `missing()` y `MissingSetting` según el proveedor activo (`ollama-url` | `openai-url`); la API key nunca falta
- [x] 1.5 Tests de `assistant-config.service.spec.ts`: proveedor por defecto, persistencia, modelo por proveedor, `missing()`

## 2. Infraestructura

- [x] 2.1 Token `OPENAI_SETTINGS` en `assistant-connection.tokens.ts` y su provider en `assistant.routes.ts`
- [x] 2.2 `OpenAiChatRepository`: mapeo de mensajes, tools y `tool_calls`/`tool_call_id` (reutilizando `ToolCall.id`), sin `tools` si no hay ninguna, `max_tokens`
- [x] 2.3 Lectura SSE por `fetch`: parseo de `data:`, `[DONE]`, cancelación con `signal`, cabecera `Authorization` solo si hay API key
- [x] 2.4 Ensamblado de `tool_calls` por `index` con argumentos troceados; JSON inválido → `{}`; emisión al terminar
- [x] 2.5 Lectura de `reasoning_content` / `reasoning` como `thinking`
- [x] 2.6 `listModels()` contra `/models` con `capabilities: ['tools']`
- [x] 2.7 `classifyOpenAiError` (red/CORS, 401/403, 404, 429, resto) y cuerpo de error del servidor
- [x] 2.8 `ProviderLlmRepository` delegante y cambio del provider de `LlmRepository` en `assistant.routes.ts`
- [x] 2.9 Tests de `openai-chat.repository.spec.ts` con un `fetch` falso: texto, razonamiento, tool calls troceadas, historial con tools, cancelación, errores
- [x] 2.10 Tests de `ProviderLlmRepository` y de `classifyOpenAiError`

## 3. Presentación

- [x] 3.1 Ajustes: selector de proveedor, URL base y API key (campo de contraseña) con el aviso de que se guarda en el navegador; mostrar solo los campos del proveedor activo
- [x] 3.2 `describe-error.ts`: casos `openai-*`
- [x] 3.3 Selector de modelo: sin indicador de tools con OpenAI-compatible y entrada manual si falla `listModels()`
- [x] 3.4 Mensaje de «falta configurar» según el proveedor en la página del asistente
- [x] 3.5 Actualizar los tests de `assistant-settings`, `model-selector` y `assistant-page`

## 4. Cierre

- [x] 4.1 `npm run build` y tests en verde
- [x] 4.2 Prueba manual contra un servidor OpenAI-compatible real (p. ej. LM Studio o llama.cpp) con una tool de Kodi, y contra Ollama para comprobar que no hay regresión _(2026-12-21: hecha con el `/v1` de Ollama, con tool de lectura y confirmación rechazada, y con el proveedor Ollama nativo sin regresión; **no se probó LM Studio ni llama.cpp**. Hallazgo del contexto de 4096 por `/v1`: ver `docs/ollama-contexto-asistente.md`)_
- [x] 4.3 Prueba de errores: URL errónea, API key inválida, CORS bloqueado _(2026-12-21: en vivo en la app, 401 con un servidor falso, CORS bloqueado con otro sin cabeceras, y URL sin escuchar y modelo inexistente contra Ollama)_
