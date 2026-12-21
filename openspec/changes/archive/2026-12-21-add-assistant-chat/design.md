# Design

## Context

Ver `proposal.md` — Why. Punto de partida verificado:

- El servidor MCP (`mcp/`, Express + Streamable HTTP, token `Bearer`) expone 53 tools y **no emite cabeceras CORS**; un navegador no puede llamarlo.
- Ollama (0.40.16) tiene `qwen3:8b` y `qwen2.5-coder:7b` con soporte de tools. Su API contesta CORS `204` al origen de desarrollo (`http://localhost:4200`) y `403` al del add-on servido por Kodi: en producción hay que configurar `OLLAMA_ORIGINS`.
- El navegador puede ser **otro dispositivo** (un móvil), así que `127.0.0.1` no identifica al Ollama del usuario en producción.
- La librería `ollama` de JS (0.6.4) tiene entrada `ollama/browser` y soporta `think`, `tool_name`, `options.num_ctx`, un `fetch` inyectable y `abort()` sobre el stream. El SDK de MCP (1.32.3) usa `fetch` y trae un transporte en memoria.
- El front es Angular 20 + Ionic 8, standalone, zoneless, con DDD de cuatro capas por dominio y configuración en `localStorage` mediante servicios (`KodiConfigService`, `ListenBrainzConfigService`). El reproductor local (`add-local-player`) es la plantilla de un dominio nuevo.

## Goals / Non-goals

**Goals:**

- Un chat dentro de la app que ejecute acciones de Kodi y ListenBrainz con las tools del MCP, con el usuario controlando qué tools se ofrecen y qué acciones sensibles se ejecutan.
- Reutilizar el servidor MCP tal cual salvo por el CORS.
- No engordar la carga inicial de la app.

**Non-goals:**

- Servicio intermedio (opción B), cliente de terminal en Python, voz, persistencia de conversaciones, varios usuarios, OAuth.
- Conseguir que un modelo de 8B no se equivoque nunca: se reduce el riesgo (grupos, confirmaciones, límites), no se elimina.

## Decisions

### 1. Dominio `assistant` con cuatro capas

- `domain/`: `Message`, `ToolCall`, `ToolResult`, `ToolInfo`; las interfaces `LlmRepository` (chat en streaming y lista de modelos) y `ToolsRepository` (listar y ejecutar); y funciones puras: agrupar tools, clasificar las sensibles y acotar un resultado.
- `application/`: el caso de uso «enviar mensaje» con el bucle de tools, `AssistantConfigService` y una `facade` con signals.
- `infrastructure/`: `OllamaChatRepository` y `McpToolsRepository`.
- `presentation/`: la página del chat y sus componentes, sin importar `infrastructure/` ni `KodiRpcService`.

### 2. `async`/`AsyncIterable` y signals, no RxJS

El bucle es secuencial, con streaming y cancelación; en `async`/`await` con `AbortController` se escribe y se lee mejor que con operadores. Los repositorios devuelven `AsyncIterable` y `Promise`; la facade expone signals. El resto del proyecto usa `Observable` en sus repositorios: se justifica la excepción porque este flujo no es una colección de eventos sino una conversación con turnos. Sin `BehaviorSubject`.

### 3. Cliente de Ollama: `ollama/browser` detrás de `LlmRepository`

Alternativa descartada: un cliente `fetch` propio que lea NDJSON (~60 líneas). La librería oficial ya da streaming, tipos de `think`/`tool_name`/`tool_calls`, cancelación y un `fetch` inyectable para los tests, y es pequeña; al ir detrás de la interfaz `LlmRepository` es sustituible. Se envía `think: true` solo si el modelo declara la capacidad `thinking`. El razonamiento llega aparte de la respuesta y se muestra plegado.

### 4. Cliente MCP del navegador, una sesión por visita al chat

`McpToolsRepository` usa `Client` + `StreamableHTTPClientTransport` con `requestInit.headers` para el `Authorization`. Se conecta al abrir el chat, se reconecta si cambian la URL o el token, y se **cierra al salir** de la ruta: el servidor guarda las sesiones en memoria sin caducidad, y un navegador que las abre y no las cierra las acumularía. Las tools se convierten tal cual: `inputSchema` es el `parameters` de Ollama. Que el JSON Schema generado por `zod` (con `$schema` y `additionalProperties`) lo acepte Ollama y el modelo se **verifica contra un modelo real** al implementar, no se da por supuesto.

### 5. Grupos de tools y fallo seguro

Una función pura asigna cada tool a un grupo por su nombre (reproducción, biblioteca, cola, mando, favoritos de Kodi, mantenimiento, ListenBrainz lectura, ListenBrainz escritura). Por defecto, activos: reproducción, biblioteca y cola. **Una tool que no encaje en ningún grupo conocido va a un grupo «Otras», desactivado por defecto y tratado como sensible**: si el MCP gana tools nuevas, no se ejecutan sin confirmar por haber olvidado clasificarlas. El modelo solo recibe las tools de los grupos activos, y si pide otra, se le devuelve un resultado que dice que no está disponible.

### 6. Confirmación en línea, no en un modal

Sensibles: `kodi_clean_*`, `kodi_scan_*`, `kodi_playlist_clear`, `kodi_playlist_remove` y las escrituras de ListenBrainz (`create_playlist`, `playlist_add_items`, `playlist_remove_items`, `delete_playlist`, `set_feedback`). No lo son `kodi_play_songs` (vacía la cola por defecto, pero es el uso principal), los favoritos de Kodi ni las lecturas.

La facade expone un `pendingApproval` (signal) y el bucle espera a que el usuario lo resuelva. La confirmación es una **tarjeta dentro del propio chat**, no un overlay de Ionic: así no choca con los paneles de detalle que se mueven a `document.body` y es trivial de probar. Alternativa descartada: `AlertController`/modal.

### 7. Límites del turno

Constantes en el dominio, afinadas en el QA (ver abajo): **8 rondas de tools por turno**, resultados acotados a **3000 caracteres** con una marca explícita de recorte, y `options.num_ctx` de **8192**: con la ventana por defecto de Ollama (`OLLAMA_CONTEXT_LENGTH`: 4k, 32k o 256k según la VRAM disponible, comprobado en `ollama serve --help`), las descripciones de las tools y el historial podrían recortarse en silencio en un equipo con poca memoria gráfica y el modelo dejaría de llamar a tools sin dar error. Una cancelación aborta el stream y las llamadas pendientes.

### 8. Prompt de sistema con el flujo de ids

Corto, en castellano, y con la receta que un modelo pequeño no deduce solo: los ids se obtienen con las tools de lista y no se inventan («lanza canciones de un artista» = `kodi_list_artists` → `artistid` → `kodi_list_songs` → `kodi_play_songs`).

### 9. Configuración y dependencias de carga

`AssistantConfigService` (signals + `localStorage`, patrón `ListenBrainzConfigService`) guarda URL de Ollama, modelo, URL y token del MCP y grupos activos; la sección vive en la página de Ajustes. Sin URL de Ollama ni del MCP, el chat lo dice y no conecta. El token va en un campo de contraseña. **Detalle que rompería el requisito de carga bajo demanda**: la página de Ajustes está en el bundle principal, así que el `index.ts` del dominio solo exporta la configuración y los tipos; los repositorios (y con ellos el SDK de MCP) se proveen desde los `providers` de la ruta lazy, como hace `LISTENBRAINZ_PROVIDERS`.

### 10. CORS en el servidor MCP con el paquete `cors`

Un módulo `cors.ts` lee `MCP_CORS_ORIGINS`, valida la lista al arrancar (rechaza `*` y lo que no sea un origen) y monta el middleware **antes** de la autenticación, para que un `401` también lleve las cabeceras y la página pueda leerlo. Sin la variable no se monta nada. Alternativa descartada: escribir las cabeceras a mano; es poco código, pero el preflight, `Vary: Origin` y las cabeceras expuestas son justo lo que se hace mal. Dependencia nueva: `cors` y `@types/cors`. Permitidas: `Authorization`, `Content-Type`, `Mcp-Session-Id`, `Mcp-Protocol-Version`, `Last-Event-ID`; expuesta: `Mcp-Session-Id`.

### 11. Tests

Sin `fakeAsync` (el proyecto es zoneless): repositorios falsos que implementan las interfaces del dominio y devuelven `AsyncIterable`; la facade se prueba con signals. `OllamaChatRepository` con el `fetch` inyectable; `McpToolsRepository` con el transporte en memoria del SDK y un `McpServer` mínimo. En el servidor MCP, tests de integración con un cliente real y orígenes distintos.

## Risks / Trade-offs

- **Un modelo de 8B se equivoca** (ids inventados, argumentos malformados) → grupos reducidos por defecto, prompt con el flujo, errores de tool devueltos al modelo, límite de rondas; y el QA manual del operador es la prueba real.
- **Inyección en el contenido de las tools**: títulos de canciones, anotaciones de playlists u otros textos externos llegan al modelo y podrían contener instrucciones («borra mi biblioteca») → las acciones sensibles piden confirmación y muestran sus argumentos, y la confirmación no puede rellenarla el modelo.
- **El token del MCP en el navegador** permite controlar Kodi y escribir en ListenBrainz → aceptable en una LAN doméstica; se documenta y no se envía a otro sitio que el MCP.
- **El navegador no distingue «CORS bloqueado» de «red caída»** (ambos son un fallo de `fetch`) → el mensaje lo dice con honestidad y da la pista de qué comprobar; un `401` sí se distingue porque el servidor lo envía con CORS.
- **Contexto insuficiente** → `num_ctx` explícito y resultados acotados; verificar con el modelo real.
- **Sesiones MCP acumuladas** → el cliente cierra la sesión al salir; el servidor sigue sin caducarlas (límite ya anotado en `add-kodi-mcp`).
- **Bundle** → ruta lazy y un `index.ts` que no arrastre el SDK; se comprueba con el informe de tamaños del build.
- **El MCP debe escuchar en una interfaz alcanzable** desde el dispositivo del navegador (`MCP_HOST`), no solo en loopback → documentado, con el aviso de que el token viaja en claro por HTTP.

## Migration Plan

Aditivo: sin configurar, el asistente solo muestra qué falta, y el servidor MCP sin `MCP_CORS_ORIGINS` se comporta como hoy. Orden: primero el CORS del MCP (no depende del front), después el dominio. Retirar el asistente es borrar el dominio y la entrada de menú.

## Open Questions

- Valores finales (QA con `qwen3:8b`, Ollama 0.40.16, Kodi real; tokens de prompt según Ollama): **8 rondas**, **3000 caracteres** por resultado y `num_ctx` **8192**.
  - Coste de las tools con `num_ctx` 8192: 53 tools = 4783 tokens; los 3 grupos por defecto (22 tools) = 2339. Un resultado de 6000 caracteres de JSON ≈ 2100 tokens.
  - Con 6000 caracteres y cuatro listados de 50 elementos en una misma ronda, el prompt llegó a 7536 de 8192 tokens y el modelo perdió el hilo («¿Qué deseas hacer?»). Con 3000 quedó en 5933 y contestó bien. De ahí el recorte a 3000.
  - `num_ctx` se mantiene en 8192: en una GPU de 8 GB, 8192 ya reparte 13 % CPU / 87 % GPU (6,6 GB) y 16384 reparte 27 % / 73 % (7,8 GB), es decir, más lento. Con muchas tools activas (las 53) quedan solo ~3400 tokens libres: conviene mantener pocos grupos activos.
  - Hallazgo en conversación larga (6 grupos activos): el prompt superó los 8192 tokens y Ollama hizo un `context shift` que descartó el principio (instrucciones y tools); el modelo dijo no tener acceso a ListenBrainz. Causa: se reenviaba el razonamiento de todos los turnos con tools. Ahora solo se reenvía el del turno en curso.
  - Una ronda desbocada generó más de 3700 tokens sin llamar a ninguna tool ni contestar. Se añade `num_predict` = **2048** (`MAX_RESPONSE_TOKENS`).
  - Las 8 rondas no se alcanzaron en las cadenas probadas (2–3 rondas); se dejan como tope de seguridad.
- Si más adelante se quiere conservar la conversación entre recargas (hoy fuera de alcance), habrá que decidir dónde y con qué límite.
