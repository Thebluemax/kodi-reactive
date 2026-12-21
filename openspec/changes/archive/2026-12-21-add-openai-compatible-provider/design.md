## Context

`LlmRepository` es el puerto del dominio (`chat()` en streaming + `listModels()`); `OllamaChatRepository` es su única implementación y se provee en `assistant.routes.ts` junto a `OLLAMA_SETTINGS`, un token con una función que lee `AssistantConfigService` en cada operación. La app es un frontend Angular zoneless dentro de un Add-on de Kodi: habla directamente desde el navegador, sin backend propio. Las llamadas a tools ya llevan un `id` generado por la app (`ToolCall.id`), porque Ollama no lo da.

## Goals / Non-Goals

**Goals:**
- Usar cualquier servidor que hable Chat Completions de OpenAI (streaming + tools) sin tocar casos de uso ni presentación del chat.
- Sin dependencia nueva y manteniendo el código fuera del bundle principal.
- Cambiar de proveedor desde Ajustes sin recargar.

**Non-Goals:**
- SDK oficial de OpenAI o de Anthropic; API de Responses; API nativa de Anthropic.
- Un backend o proxy propio para ocultar la API key.
- Detectar capacidades de modelos que no las declaran.
- Mostrar más de un proveedor a la vez.

## Decisions

**1. `fetch` + SSE a mano, sin SDK.** El SDK `openai` añade peso y asume Node/navegador con sus propias opciones; el formato SSE de Chat Completions es trivial (`data: {...}` y `data: [DONE]`). Se lee `response.body` con `TextDecoder`, se corta por líneas y se parsea cada `data:`. Se reutiliza `ASSISTANT_FETCH` para poder testear con un `fetch` falso, y la `signal` se pasa a `fetch`, así cancelar corta la lectura.

**2. Ensamblado de tool calls.** OpenAI envía `delta.tool_calls[]` con `index`, y `function.arguments` llega en trozos de texto. Se acumulan por `index` (nombre + argumentos concatenados) y se emiten UNA vez, completas, al llegar `finish_reason` (o `[DONE]`), con los argumentos ya parseados con `JSON.parse`; si el JSON no es válido se emite `{}` y no se rompe el turno. Esto encaja con `ChatChunk.toolCalls`, que ya espera llamadas completas.

**3. `ToolCall.id` como `tool_call_id`.** No hace falta cambiar el dominio: al enviar el historial, el `tool_calls[].id` del mensaje assistant y el `tool_call_id` del mensaje `tool` salen de `ToolCall.id` / `ToolResult.callId`, que ya coinciden. Los servidores aceptan cualquier cadena como id mientras ambos extremos casen. Los `arguments` se envían serializados (`JSON.stringify`), como exige OpenAI.

**4. Razonamiento solo de lectura.** Se lee `delta.reasoning_content` y, si no está, `delta.reasoning` (DeepSeek/vLLM/llama.cpp y OpenRouter/Ollama-compat respectivamente) y se emite como `thinking`. No se envía ningún parámetro para activarlo ni se reenvía en el historial: los servidores no lo aceptan de forma uniforme y el historial ya recorta el razonamiento viejo. `supportsThinking` no se usa con este proveedor.

**5. Capacidades.** `/v1/models` solo da `id`. Cada modelo se devuelve con `capabilities: ['tools']`: de lo contrario se avisaría siempre de «sin soporte de tools». Si el modelo no soporta tools el servidor responderá con error y se mostrará tal cual.

**6. Parámetros.** `max_tokens` recibe `request.maxTokens`; `contextLength` se ignora (es de Ollama: `num_ctx`). `stream: true`, `tools` solo si hay alguna (algunos servidores rechazan `tools: []`) y `tool_choice` se omite.

**7. Proveedor activo con un `LlmRepository` delegante.** Se añade `ProviderLlmRepository` (provisto en lugar de `OllamaChatRepository`), que inyecta ambos repositorios concretos y `AssistantConfigService.provider()` y delega en cada llamada. Sigue el patrón existente de leer los ajustes en cada operación, así que no hay que reconstruir el grafo de inyección al cambiar de proveedor. Los dos repositorios son hojas sin estado, baratos de mantener. Alternativa descartada: `useFactory` con el proveedor, que fijaría el repositorio al abrir la ruta.

**8. Ajustes.** Claves nuevas en `localStorage`: `assistant-provider`, `assistant-openai-url`, `assistant-openai-key`, `assistant-openai-model`. El modelo de Ollama conserva `assistant-model`, para no migrar nada ni arrastrar un nombre de modelo de un proveedor al otro. `AssistantConfigService` expone `provider`, `openAiUrl`, `openAiKey`, `openAiSettings` (computed) y un `model` efectivo que depende del proveedor. `missing()` pide `ollama-url` u `openai-url` según el proveedor; la API key nunca falta. La URL base se guarda tal cual (p. ej. `http://host:1234/v1`) y se le concatena `/chat/completions` o `/models`, quitando barras finales; no se adivina el `/v1`.

**9. Errores.** Nuevos `AssistantErrorKind`: `openai-unreachable`, `openai-unauthorized`, `openai-error`. `classifyOpenAiError(error, url)` reutiliza `isNetworkFailure`; el repositorio lanza un error propio con `status` cuando `response.ok` es falso, leyendo `error.message` del cuerpo JSON si existe. 401/403 → `openai-unauthorized`, 404 → pista de URL base y modelo, 429 → límite o cuota, resto → `openai-error`. `describe-error.ts` añade los casos nuevos.

**10. Selector de modelo.** Si `listModels()` falla con el proveedor OpenAI-compatible (muchos proxies no exponen `/models`), el selector permite escribir el nombre a mano; es una entrada de texto que llama a `config.setModel`.

## Risks / Trade-offs

- **API key en el navegador** → queda en `localStorage`, visible para quien use esa instancia y para cualquier script de la página. Mitigación: aviso en Ajustes; se envía solo al servidor configurado; se recomienda un proxy propio o claves con límite de gasto.
- **CORS** → casi ninguna API comercial lo permite desde un navegador. Mitigación: mensaje de error explícito con la pista de CORS; es adecuado para servidores locales o un proxy propio.
- **Diferencias entre servidores** → cada uno trata `tools`, `reasoning` y `max_tokens` a su manera. Se usa el mínimo común y se muestra el error del servidor tal cual.
- **Sin capacidades reales** → un modelo sin tools no se avisa de antemano; el fallo llega en el primer mensaje con tools.
- **Contexto de Ollama por `/v1`** → la API de Chat Completions no permite pedir `num_ctx`; Ollama usa el del servidor (4096 por defecto). Con 5 grupos de tools el prompt base ya son ~3960 tokens y Ollama trunca el principio del prompt sin avisar, con respuestas en inglés o «no tengo herramientas». Mitigación documentada en `mcp/README.md` («Contexto del modelo del asistente»): `OLLAMA_CONTEXT_LENGTH` o un `Modelfile` con `num_ctx`, y ayuda en el campo de la URL base. Verificado en QA (2026-12-21).
- **Tool calls sin streaming real** → se emiten al final del turno, no a medida que se escriben; igual que hoy con Ollama en la práctica.

## Migration Plan

Aditivo: el proveedor por defecto es Ollama y sus claves de `localStorage` no cambian, así que los usuarios actuales no notan nada. Sin migración de datos.

## Open Questions

- ¿Hace falta soportar `max_completion_tokens` (modelos o1/gpt-5 de OpenAI) además de `max_tokens`? Por ahora no: el objetivo son servidores locales y proxies.
