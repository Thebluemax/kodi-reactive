# Design

## Context

`ToolsRepository` (`listTools`, `callTool`, `close`) es el único punto por el que el asistente toca las tools. Su implementación actual es `McpToolsRepository`, provista en `assistant.routes.ts`. Grupos (`tool-groups.ts`) y confirmación (`sensitive-tools.ts`) se deciden por nombre de tool. La lógica de referencia está en `mcp/src/tools/{playback,library-read,queue}.ts`, como funciones sobre un cliente con `query` y `command`, la misma forma que `KodiRpcService`.

## Goals / Non-Goals

**Goals:**

- Asistente funcional sin servidor MCP para reproducción, biblioteca y cola.
- Paridad de nombres, esquemas y resultados con el MCP.

**Non-Goals:**

- Resto de grupos, ListenBrainz, definiciones compartidas con `mcp/`, selector de origen.

## Decisions

- **Las tools nativas llaman a `KodiRpcService` desde `assistant/infrastructure`**, no a facades de otros dominios. El issue proponía facades, pero `music` y `video` no los tienen y sus casos de uso no ofrecen los filtros por id, la paginación ni el recorte de propiedades de las tools. Usarlos exigiría ampliar contratos de una docena de subdominios. `shared/` es accesible desde infraestructura y no se importa `infrastructure/` ajeno.
- **Un fichero por grupo** (`native-tools/{playback,library-read,queue}.tools.ts`), cada tool como definición (nombre, descripción, JSON Schema) más función sobre un puerto mínimo `query`/`command`. Así la fase 2 puede moverlas a una carpeta compartida. Alternativa descartada ahora: importar `mcp/src/tools` en la app, que arrastra `zod` y el SDK de servidor.
- **Validación propia y pequeña** de tipo, obligatorios, rango y enumerado sobre el JSON Schema. Sin dependencia nueva.
- **`CompositeToolsRepository`** implementa `ToolsRepository` con el nativo y el MCP. `listTools` une ambas listas descartando del MCP los nombres nativos; `callTool` va al nativo si el nombre es suyo; `close` delega en el MCP.
- **Aviso de MCP**: el compuesto captura el `AssistantError` al listar, devuelve las nativas y guarda el error. El contrato gana `takeWarning()`, y la facade lo expone en un signal aparte de `error`, para no marcar el turno como fallido. Un fallo al ejecutar una tool del MCP sigue cortando el turno, como hoy.
- **Configuración**: `missing` deja de incluir `mcp-url` y `mcp-token`; el compuesto consulta el MCP solo si hay ambos.

- **«Pon X» usa `kodi_play` con `artistid`.** Copiar una lista de ids de canciones era el paso donde el modelo agotaba los 2048 tokens. A cambio suena en orden, no mezclado.
- **Ollama sin razonamiento** (`think: false`), decidido por el operador: responde antes. En #309, sin razonamiento, el modelo se saltaba `kodi_list_artists`. El servidor OpenAI-compatible no cambia.
- **Temperatura 0,2 en Ollama** (operador): elección de tool más predecible. No se envía al servidor OpenAI-compatible, porque algunos modelos rechazan un valor distinto del suyo.
- **Respuesta vacía:** si no hay texto ni llamadas, el turno se cierra con un mensaje que lo dice.

## Risks / Trade-offs

- [Las definiciones se duplican y pueden divergir] → spec que fija nombres y esquemas; fase 2 las unifica.
- [Cancelar no deshace una orden ya enviada a Kodi] → la señal cancela la petición en curso y no se envían las siguientes.
- [Con MCP contra otro Kodi, ganan las nativas y actúan sobre el de la app] → comportamiento acordado; queda dicho en los ajustes.
- [`listTools` espera al MCP caído antes de responder] → mismo tiempo de espera que hoy; no se añade uno propio.
