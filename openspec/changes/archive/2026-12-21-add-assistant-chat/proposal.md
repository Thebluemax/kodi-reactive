# Proposal

## Why

Hoy la app controla Kodi con botones: para pedir «ponme cinco canciones de Soda Stereo» hay que navegar por la biblioteca. Ya existe un servidor MCP (`mcp/`) con 53 tools sobre Kodi y ListenBrainz, y Ollama corre en la red doméstica con modelos que saben llamar a tools. Falta el puente: un **chat dentro de la propia app** en el que se escribe lo que se quiere y un modelo local lo ejecuta usando esas tools, sin salir del front ni depender de un script de terminal.

## What Changes

- Nueva sección **«Asistente»**: un chat en la app Angular donde un modelo de Ollama responde en streaming y, cuando hace falta, **llama a las tools del servidor MCP** (reproducir, buscar en la biblioteca, favoritos, estadísticas y playlists de ListenBrainz…). Conserva el patrón del script de ejemplo: listar las tools del MCP → convertirlas a tools de Ollama → `/api/chat` → ejecutar los `tool_calls` contra el MCP y devolver el resultado → repetir hasta que el modelo conteste con texto.
- **Todo en el navegador**: el front habla directamente con Ollama y con el MCP. No hay servicio intermedio.
- **Selección de tools por grupos**: un modelo de 8B se confunde con 53 tools y gasta su contexto en descripciones, así que por defecto solo se le ofrecen las de reproducción, biblioteca y cola. El usuario activa el resto por grupos.
- **Confirmación en la app antes de las acciones sensibles** (limpiar la biblioteca, escanear, vaciar o quitar de la cola, y toda escritura en ListenBrainz). La guarda `confirm: true` del MCP no protege frente a un modelo, que puede rellenarla solo; el diálogo sí.
- **Ajustes del asistente**: URL de Ollama, modelo, URL y token del MCP, y grupos de tools activos, guardados en el navegador.
- **Servidor MCP con CORS por lista de orígenes** (`MCP_CORS_ORIGINS`): hoy un navegador no puede llamarlo. Sin la variable, el comportamiento no cambia.
- Ruta lazy y entrada de menú «Asistente». El SDK de MCP es pesado: solo se descarga al abrir el chat.

## Capabilities

### New Capabilities

- `assistant-chat`: un chat en el navegador en el que un modelo de Ollama usa las tools de un servidor MCP, con selección de tools por grupos, confirmación de las acciones sensibles, límite de iteraciones y configuración propia.
- `mcp-browser-access`: el servidor MCP acepta peticiones de navegadores desde una lista de orígenes configurada, con preflight y las cabeceras que necesita un cliente MCP en el navegador.

### Modified Capabilities

<!-- Ninguna. `add-kodi-mcp` aún no está archivado y no existe `openspec/specs/kodi-mcp`, así que el CORS del servidor va en una capability nueva y no como modificación de otra. -->

## Impact

- **Código nuevo en el front**: dominio `src/app/domains/assistant/` con las cuatro capas (domain, application, infrastructure, presentation), ruta lazy y entrada de menú en `layout/`, icono en `src/icons.ts`.
- **Ajustes**: la página de Ajustes gana la configuración del asistente.
- **Código en el servidor MCP** (`mcp/`): módulo de CORS, nueva variable `MCP_CORS_ORIGINS`, tests de integración y documentación en `mcp/README.md`.
- **Dependencias nuevas en el front**: `@modelcontextprotocol/sdk` (cliente) y, según se decida en el diseño, la librería `ollama` de JS o un cliente `fetch` propio.
- **Fuera del código, a configurar por el usuario**: en producción, `OLLAMA_ORIGINS` (y `OLLAMA_HOST` si Ollama no está en la misma máquina que el navegador), porque Ollama rechaza (403) el origen del add-on servido por Kodi.
- **Riesgo asumido**: el token del MCP queda guardado en el navegador y permite controlar Kodi y escribir en la cuenta de ListenBrainz. Es aceptable en una red doméstica, no si el front se expone fuera.
- **No toca**: el canal WebSocket, el reproductor de Kodi ni los dominios existentes.
