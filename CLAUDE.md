# Kodi Reactive

Frontend Angular + Ionic (standalone, zoneless) empaquetado como Add-on de Kodi. La versión actual del proyecto y sus dependencias se consultan en `package.json`.

## Arquitectura y Comunicación
- **DDD estricto** en `src/app/domains/{music,video,library,files,favourites,remote,settings}/`:
  - `domain/` — entidades e interfaces de repositorio (sin Angular ni HTTP).
  - `application/` — casos de uso y facades.
  - `infrastructure/` — repositorios JSON-RPC.
  - `presentation/` — componentes standalone, OnPush, signals.
- `src/app/layout/` (shell) · `src/app/shared/` (RPC, socket, UI, pipes, utils).
- **WebSockets:** `KodiSocketService` (puerto 9090 configurable en Ajustes).
- **JSON-RPC HTTP:** `KodiRpcService` (prod: `window.location`; dev: `ops/proxy.js` para CORS).
- **UI:** Tema claro/oscuro nativo (preferencia SO).

## Cómo trabajar (Convenciones y Herramientas)
- **Skill oficial de Angular:** usarla siempre como referencia para patrones, APIs y mejores prácticas (standalone, `OnPush`, `signals`/`computed`, `@if`/`@for`/`@switch`, `inject()`, zoneless). Sin `NgModule` ni `BehaviorSubject` nuevo salvo justificación.
- **Codegraph:** consultar el grafo de dependencias antes de refactorizar o tocar código transversal, en lugar de leer archivos a ciegas (ahorra contexto y evita romper contratos DDD).
- **OpenSpec:** seguir la especificación/flujo de OpenSpec para definir cambios, diseñar e implementar tareas de forma estructurada.
- **Memoria:** usar la **memoria nativa por defecto** de Claude Code para persistir decisiones de arquitectura y contexto entre sesiones (el MCP de memoria está deshabilitado).
- **DDD:** no importar `infrastructure/` ni `KodiRpcService` directamente desde `presentation/`. Toda llamada a Kodi pasa por su caso de uso/facade y repositorio.
- **Cambios mínimos:** no tocar archivos ajenos a la tarea; si detectas deuda técnica fuera de alcance, repórtala sin modificarla.
- **Respuestas:** directas, con rutas de archivo exactas y sin resúmenes innecesarios.

## Flujo de trabajo y GitHub Issues (`gh`)
1. **Analizar y especificar:** revisar la tarea con el operador usando OpenSpec (y Codegraph si impacta varios archivos/dominios). Si es grande, dividir en subtareas atómicas.
2. **Issues con `gh`:** crear issue antes de implementar (1 sola etiqueta: `feature` | `bugfix` | `enhancement`):
   `gh issue create --title "descripción" --label <label> --body "contexto"`
3. **Implementar** siguiendo DDD y la skill oficial de Angular.
4. **Cierre:** verificar build/tests, explicar qué se tocó y cómo probarlo manualmente.
5. **NUNCA** dar una tarea por finalizada ni ejecutar `gh issue close` sin verificación QA del operador.