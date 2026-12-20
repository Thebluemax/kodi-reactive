# Design

## Context

Ver `proposal.md` — Why. ListenBrainz expone una API REST sobre `https://api.listenbrainz.org` (HTTPS obligatorio). Las lecturas (estadísticas, historial, consulta de playlists y de feedback) son públicas; las escrituras (crear/editar playlists, marcar favoritos) exigen la cabecera `Authorization: Token <token>` con el token de usuario de `https://listenbrainz.org/settings/`. La API pide un `User-Agent` identificable y limita a **1 petición por segundo** (cabecera `X-RateLimit-Reset-In`).

El front ya consume la parte de lectura vía `ListenBrainzHttpRepository`, pero ese código está atado a la DI de Angular, `HttpClient`, `Observable` y `ListenBrainzConfigService`, y es solo lectura: no sirve en Node y no cubre escrituras. El paquete `mcp/` (ver change `add-kodi-mcp`) ya aporta un `McpServer` sobre HTTP/SSE con protección por token; ListenBrainz se suma como un segundo dominio de tools en ese mismo servidor.

## Goals / Non-Goals

**Goals:**

- Tools que un agente invoque para: leer estadísticas de un usuario, consultar y crear playlists, y gestionar favoritos ("loves").
- Un cliente ListenBrainz en Node que haga lecturas y escrituras, con token por entorno, `User-Agent` identificable y respeto del límite de 1 req/s.
- Reutilizar el servidor MCP y su seguridad ya existentes; no levantar un segundo proceso.
- Config y secreto 100% por entorno; degradación limpia a solo lectura si falta el token.

**Non-Goals:**

- No se duplica ni se modifica el repositorio de ListenBrainz del front; siguen siendo dos artefactos independientes.
- No se cubre el envío de escuchas (`submit-listens`) en esta versión: el alcance pedido es estadísticas, playlists y favoritos.
- No se resuelven MBIDs ni se hace scrobbling; las tools trabajan con los identificadores (recording MBID, playlist MBID, nombre de usuario) que la propia API usa.
- No se implementa OAuth: el único método de escritura es el token de usuario por entorno.

## Decisions

### 1. Segundo dominio de tools en el paquete `mcp/`, no un paquete nuevo

Las tools de ListenBrainz se registran en el mismo `McpServer` que las de Kodi (`mcp/src/tools/listenbrainz/*`). Reutilizan el transporte HTTP/SSE y la protección por `MCP_TOKEN`. Alternativa descartada: un segundo servidor MCP — obligaría al operador a arrancar y proteger dos procesos para un caso que comparte transporte y seguridad.

### 2. Cliente ListenBrainz propio en Node

Un `ListenBrainzClient` que hace `fetch` contra `LISTENBRAINZ_API_URL`:

- **GET** para lecturas; **POST** con `Content-Type: application/json` para escrituras.
- Cabecera `Authorization: Token <LISTENBRAINZ_TOKEN>` solo en las escrituras.
- `User-Agent` fijo e identificable (nombre de la app + contacto), configurable por entorno.
- **Throttling** a 1 req/s respetando `X-RateLimit-Reset-In`, para no ser bloqueado.
- Mapea el 204 No Content de estadísticas a `null` ("aún no calculado"), igual que el front, para distinguirlo de "calculado y vacío".

Es el equivalente Node (y con escrituras) de `ListenBrainzHttpRepository`.

### 3. Tools agrupadas por dominio, validadas con zod

- `stats.ts`: top artistas/releases/recordings por rango (`week|month|year|all_time|...`), actividad de escucha, e historial de escuchas con paginación por `max_ts`.
- `playlists.ts`: listar playlists del usuario y las creadas para él; obtener una por MBID; crear (JSPF con título y, opcional, grabaciones por MBID); añadir items; quitar item(s) por índice; borrar la playlist.
- `feedback.ts`: marcar love/hate/quitar (`score` 1/-1/0) sobre un recording MBID; listar las grabaciones con love de un usuario (filtro por `score`); consultar el feedback de una lista de grabaciones.

Cada tool declara su entrada con `zod` y delega en `ListenBrainzClient`. Los identificadores que devuelve una tool (recording MBID, playlist MBID) son los que consumen las demás.

### 4. Endpoints de ListenBrainz que usan las tools

Base `https://api.listenbrainz.org`. Verificados contra la doc oficial (ver Sources):

- **Estadísticas / escuchas** (lectura, sin token):
  - `GET /1/stats/user/{user}/artists|releases|recordings` (query `range`, `count`, `offset`)
  - `GET /1/stats/user/{user}/listening-activity` (query `range`)
  - `GET /1/user/{user}/listens` (query `count`, `max_ts`)
- **Playlists**:
  - `GET /1/user/{user}/playlists` (token opcional: incluye privadas) y `GET /1/user/{user}/playlists/createdfor` (público)
  - `GET /1/playlist/{playlist_mbid}` (query `fetch_metadata`)
  - `POST /1/playlist/create` — **token** — JSPF con `title` y grabaciones opcionales
  - `POST /1/playlist/{playlist_mbid}/item/add` (y `/item/add/{offset}`) — **token** — JSPF con grabaciones
  - `POST /1/playlist/{playlist_mbid}/item/delete` — **token** — body `{ "index", "count" }`
  - `POST /1/playlist/{playlist_mbid}/delete` — **token**
- **Favoritos / feedback**:
  - `POST /1/feedback/recording-feedback` — **token** — body `{ "recording_mbid", "score" }`, `score` 1=love, -1=hate, 0=quitar
  - `GET /1/feedback/user/{user}/get-feedback` (query `score`, `count`, `offset`, `metadata`)
  - `GET|POST /1/feedback/user/{user}/get-feedback-for-recordings` (lista de MBIDs; mantener ≤ ~75 por petición)

### 5. Seguridad y secretos por configuración

- **Token de usuario de ListenBrainz**: `LISTENBRAINZ_TOKEN` por entorno. Nunca en el código ni en el repo. Es un secreto: no se registra en logs.
- **Degradación sin token**: si falta, el server arranca igual (las lecturas no lo necesitan), pero cada tool de escritura se rechaza con un error que nombra `LISTENBRAINZ_TOKEN`.
- **Usuario por defecto**: `LISTENBRAINZ_USER` para las consultas que piden nombre de usuario; una tool puede sobrescribirlo con un argumento explícito.
- El endpoint MCP sigue protegido por `MCP_TOKEN` y el bind a loopback del server existente; ListenBrainz no relaja esa protección.

## Risks / Trade-offs

- **El token da acceso de escritura a la cuenta de ListenBrainz del usuario** → mitigación: solo por entorno, nunca en repo/logs; sin token no hay escrituras; el endpoint MCP ya está protegido por `MCP_TOKEN` y loopback.
- **Las escrituras tienen efecto real inmediato** (crear/borrar playlists, marcar favoritos) → mitigación: descripciones de tool claras; `delete` de playlist identifica por MBID exacto; no hay borrado masivo.
- **Límite de 1 req/s** → mitigación: throttle en el cliente respetando `X-RateLimit-Reset-In`; documentar que ráfagas grandes serán lentas por diseño.
- **MBIDs requeridos para loves y para poblar playlists** → las tools trabajan con MBIDs; obtenerlos es responsabilidad del agente (de las propias estadísticas o de otra fuente). Se documenta como entrada esperada.
- **`get-feedback-for-recordings` puede dar 502 con muchas grabaciones** → la tool limita el tamaño del lote (~75) y lo documenta.

## Migration Plan

Extensión aislada del paquete `mcp/`: no hay migración de datos ni despliegue acoplado al front. Se añaden el cliente, su config y las tools de ListenBrainz y se registran en el server. Retirarlo es quitar esos ficheros y su registro; no deja rastro en el front ni en las tools de Kodi.

## Sources

- ListenBrainz API — índice y core: https://listenbrainz.readthedocs.io/en/latest/users/api/index.html , https://listenbrainz.readthedocs.io/en/latest/users/api/core.html
- Playlists: https://listenbrainz.readthedocs.io/en/latest/users/api/playlist.html
- Feedback (recordings) y JSON de feedback: https://listenbrainz.readthedocs.io/en/latest/users/api/recordings.html , https://listenbrainz.readthedocs.io/en/latest/users/feedback-json.html
