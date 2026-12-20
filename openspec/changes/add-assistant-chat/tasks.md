# Tasks

## 1. Servidor MCP: acceso desde el navegador (CORS)

- [x] 1.1 En `mcp/`, crear el módulo de CORS que lee `MCP_CORS_ORIGINS` (lista separada por comas), la valida al arrancar —rechaza `*` y todo valor que no sea un origen (esquema, host y puerto opcional, sin ruta), nombrando la variable— y devuelve la lista, o nada si está vacía; verificar con tests unitarios (lista válida, vacía, con `*`, con ruta, con espacios y mayúsculas) y que `loadConfig` la incorpora
- [ ] 1.2 Añadir `cors` y `@types/cors` y montar el middleware antes de la autenticación solo cuando hay lista: origen permitido (no `*`) con `Vary: Origin`, métodos `GET, POST, DELETE, OPTIONS`, cabeceras `Authorization, Content-Type, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID` y `Mcp-Session-Id` expuesta; el preflight no exige token; verificar con tests de integración con un cliente HTTP real: origen listado → cabecera de origen permitido; no listado → sin ella; preflight sin token → éxito con las cabeceras; `401` de un origen listado con cabeceras de CORS; sin variable → ninguna cabecera de CORS; `Mcp-Session-Id` legible
- [ ] 1.3 Documentar en `mcp/README.md` `MCP_CORS_ORIGINS`, el `OLLAMA_ORIGINS` y `OLLAMA_HOST` del lado de Ollama, que el MCP debe escuchar en una interfaz alcanzable desde el navegador y que el token viaja en claro; verificar ejecutando un preflight con `curl` contra el servidor arrancado y que las variables y valores del README coinciden con el código

## 2. Dominio del asistente (`domains/assistant/domain/`)

- [ ] 2.1 Definir las entidades `Message` (rol, contenido, razonamiento, llamadas a tool), `ToolCall`, `ToolResult` y `ToolInfo`, y las interfaces `LlmRepository` (chat en streaming y lista de modelos con sus capacidades) y `ToolsRepository` (listar y ejecutar), sin Angular ni HTTP; verificar que compila y que el dominio no importa nada de Angular ni de las librerías de Ollama o MCP
- [ ] 2.2 Implementar la asignación de tools a grupos (reproducción, biblioteca, cola, mando, favoritos de Kodi, mantenimiento, ListenBrainz lectura, ListenBrainz escritura, y «Otras» para lo no reconocido) y los grupos activos por defecto (reproducción, biblioteca y cola); verificar con specs que cada una de las 53 tools actuales cae en su grupo, que un nombre desconocido cae en «Otras» y que «Otras» no está activo por defecto
- [ ] 2.3 Implementar la clasificación de tools sensibles (`kodi_clean_*`, `kodi_scan_*`, `kodi_playlist_clear`, `kodi_playlist_remove` y las escrituras de ListenBrainz; y todo lo de «Otras»); verificar con specs que lo sensible lo es, que `kodi_play_songs`, los favoritos de Kodi, el control de reproducción y las lecturas no lo son, y que una tool desconocida sí
- [ ] 2.4 Implementar el acotado de resultados (límite de caracteres con una marca explícita de recorte) y las constantes del turno (rondas máximas, límite de caracteres, `num_ctx`) y el prompt de sistema con el flujo de ids; verificar con specs que un resultado corto no cambia, uno largo se recorta con la marca y uno exactamente en el límite no se recorta

## 3. Infraestructura del asistente (`domains/assistant/infrastructure/`)

- [ ] 3.1 Añadir la dependencia `ollama` e implementar `OllamaChatRepository` con `ollama/browser`: chat en streaming que entrega contenido, razonamiento y llamadas a tool, `think` solo si el modelo declara la capacidad, `num_ctx`, mensajes de tool con `tool_name`, cancelación, y la lista de modelos (`/api/tags`) con sus capacidades (`/api/show`); verificar con un `fetch` inyectado que simula un stream: reparte los fragmentos en orden, no manda `think` a un modelo sin esa capacidad, la cancelación corta el stream y un error HTTP se propaga
- [ ] 3.2 Añadir la dependencia `@modelcontextprotocol/sdk` e implementar `McpToolsRepository` con el cliente MCP del navegador (cabecera `Authorization`, una sesión que se cierra al salir de la ruta y se reabre si cambia la configuración): listar tools como `ToolInfo` y ejecutar una tool devolviendo `ToolResult` con su indicador de error; verificar con el transporte en memoria del SDK y un `McpServer` mínimo: lista las tools, ejecuta una con éxito, una que falla vuelve como error y no como excepción, y cerrar libera la sesión
- [ ] 3.3 Clasificar los fallos de conexión en tipos del dominio (Ollama inaccesible, MCP inaccesible, token del MCP inválido) distinguiendo el `401` de un fallo de red o de CORS, que el navegador no diferencia; verificar con specs de cada clasificación y que el mensaje de red/CORS lo dice y da la pista de qué comprobar

## 4. Aplicación del asistente (`domains/assistant/application/`)

- [ ] 4.1 Implementar `AssistantConfigService` (signals y `localStorage`): URL de Ollama, modelo (por defecto `qwen3:8b`), URL y token del MCP y grupos activos, sin URL de Ollama por defecto y con el estado «sin configurar»; verificar con specs que la configuración persiste, que los valores por defecto son los acordados y que sin las dos URL el estado es «sin configurar»
- [ ] 4.2 Implementar el caso de uso «enviar mensaje» con el bucle de tools: ofrece solo las tools de los grupos activos, ejecuta las que pide el modelo y le devuelve cada resultado acotado, entrega los errores de tool al modelo, rechaza con un resultado una tool no ofrecida, se detiene al alcanzar el máximo de rondas y se puede cancelar; verificar con repositorios falsos un spec por escenario del spec (tool simple, varias en cadena, error de tool, tool no ofrecida, límite de rondas, cancelación, resultado recortado)
- [ ] 4.3 Añadir la confirmación de las acciones sensibles al bucle: una tool sensible espera la decisión del usuario, y si la acepta se ejecuta y si la rechaza el modelo recibe que el usuario rechazó, y cancelar el turno mientras hay una pendiente la descarta; verificar con specs: aceptar, rechazar, no sensible sin confirmación, y cancelar con una confirmación pendiente
- [ ] 4.4 Implementar la `facade` con signals: mensajes (incluida la respuesta en curso), estado (inactivo, generando, esperando confirmación, error), confirmación pendiente, grupos activos, modelos disponibles y «nueva conversación»; verificar con specs sobre repositorios falsos que los signals reflejan cada estado y que «nueva conversación» vacía el historial

## 5. Presentación del asistente (`domains/assistant/presentation/`)

- [ ] 5.1 Crear la página del chat (standalone, OnPush, signals): conversación con la respuesta en streaming, el razonamiento plegado, cada ejecución de tool con su nombre, argumentos y resultado, caja de entrada, interrumpir y nueva conversación; verificar con specs del componente sobre una facade falsa y en el navegador con un modelo real
- [ ] 5.2 Mostrar el estado «sin configurar» y los errores de conexión (Ollama, MCP, token) con su pista, sin intentar conectar si falta alguna URL; verificar en el navegador apagando Ollama, con un token incorrecto y sin configuración
- [ ] 5.3 Crear la tarjeta de confirmación en línea dentro de la conversación, con el nombre de la tool y sus argumentos, y botones de aceptar y rechazar; verificar con specs y en el navegador pidiendo una acción sensible (aceptar y rechazar)
- [ ] 5.4 Crear el selector de modelo (con la indicación de cuáles soportan tools y el aviso si el elegido no la tiene) y los controles de los grupos de tools activos; verificar en el navegador que cambiar de modelo y de grupos afecta al siguiente mensaje
- [ ] 5.5 Añadir a la página de Ajustes la sección del asistente (URL de Ollama, URL del MCP, token en campo de contraseña): verificar en el navegador que persiste al recargar y que el token no se muestra en claro

## 6. Ruta, menú y carga bajo demanda

- [ ] 6.1 Registrar la ruta `assistant` (lazy, con los `providers` de sus repositorios en la propia ruta), la entrada de menú «Asistente» en `layout/` y su icono en `src/icons.ts`; verificar que navega a la sección y que el icono aparece
- [ ] 6.2 Exponer el API público del dominio por su `index.ts` sin reexportar la infraestructura y comprobar la carga bajo demanda; verificar con el informe de tamaños de `npm run build` que el SDK de MCP y la librería de Ollama están en el chunk lazy y no en el principal, y que el tamaño inicial no crece de forma apreciable

## 7. Verificación global

- [ ] 7.1 Pasar `npm run build` y `npm test` del front y `npm test` de `mcp/`; verificar que todo queda en verde y que el resto de dominios no cambia
- [ ] 7.2 Revisión manual del operador contra un Ollama y un MCP reales (`qwen3:8b`): lanzar canciones de un artista encadenando tools, pausar, rechazar y aceptar una acción sensible, activar el grupo de ListenBrainz y consultar estadísticas, interrumpir una respuesta, empezar una conversación nueva, y provocar los errores (Ollama apagado, token incorrecto, origen sin permiso); confirmar el efecto en Kodi y en ListenBrainz
- [ ] 7.3 Afinar con lo observado en el QA las rondas máximas, el límite de caracteres y `num_ctx`, y dejar los valores finales anotados en `design.md`; verificar que los specs de esas constantes siguen en verde
