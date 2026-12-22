# Proposal

## Why

El asistente de chat solo puede actuar sobre Kodi a través del servidor MCP (`mcp/`), que el usuario tiene que levantar aparte, con token, puerto y CORS. Quien no pueda hacerlo se queda sin asistente. La app se sirve desde el propio Kodi y ya habla JSON-RPC con él, así que puede ofrecer las tools al modelo por sí misma (#314).

## What Changes

- La app ofrece de forma nativa las 22 tools de Kodi de los grupos activos por defecto (reproducción, biblioteca y cola), con los mismos nombres, descripciones y parámetros que el servidor MCP.
- El servidor MCP pasa a ser opcional: sin URL ni token, el asistente funciona con las tools nativas.
- Con MCP configurado, se ofrecen las nativas más las del MCP que no existan de forma nativa; en los nombres repetidos gana la nativa.
- Un fallo del MCP deja de impedir el turno: se sigue con las nativas y se avisa al usuario.
- Sin selector nuevo en la interfaz: los ajustes del MCP se presentan como opcionales.
- Surgido en QA («pon Madonna» acababa sin respuesta): el prompt pone la música de un artista con su id, sin listar canciones; Ollama se usa sin razonamiento; una respuesta vacía se dice en el chat.

Fuera de alcance: mando, favoritos, mantenimiento y ListenBrainz nativos (siguen disponibles por MCP), y compartir las definiciones entre `mcp/` y la app (fase 2 del issue).

## Capabilities

### New Capabilities

- `assistant-native-tools`: tools de Kodi ejecutadas por la propia app, sin servidor MCP, y su combinación con las del MCP.

### Modified Capabilities

- `assistant-chat`: las tools ya no vienen solo del MCP; su configuración es opcional y su fallo no corta el turno.
- `kodi-mcp`: los listados de canciones y géneros devuelven solo lo que el modelo usa.

## Impact

- `src/app/domains/assistant/`: repositorios nuevos (nativo y compuesto), configuración, facade, rutas, ajustes y página del chat.
- `src/app/shared/enums/methods.ts`: métodos JSON-RPC que falten.
- `mcp/`: canciones y géneros compactos, como las nativas.
- Sin dependencias nuevas.
