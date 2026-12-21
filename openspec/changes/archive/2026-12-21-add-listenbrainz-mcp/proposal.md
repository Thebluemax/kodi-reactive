# Proposal

## Why

ListenBrainz solo se consume hoy desde el front Angular, y en modo SOLO LECTURA: `ListenBrainzHttpRepository` expone estadísticas por HTTP sin token ni cuerpo de envío. No hay forma de que un agente de IA lea las estadísticas de escucha de un usuario, consulte o cree sus playlists (JSPF), ni gestione sus favoritos ("loves") de forma programática. La API de ListenBrainz ya expone todo eso —incluidas las escrituras con token de usuario—; falta un puente que lo presente como herramientas (tools) que un agente pueda invocar.

El repo ya tiene un paquete `mcp/` con un servidor MCP (transporte HTTP/SSE, token de endpoint, config por entorno) para controlar Kodi. ListenBrainz encaja como un segundo dominio de tools en ese mismo servidor: reutiliza su transporte y su seguridad, sin levantar un proceso aparte.

## What Changes

- **Extender el paquete `mcp/`** con un segundo dominio de tools, **ListenBrainz**, montado en el mismo `McpServer` (mismo transporte HTTP/SSE y misma protección de endpoint que las tools de Kodi).
- **Cliente ListenBrainz propio en Node** (`fetch`): habla con `https://api.listenbrainz.org`. A diferencia del repositorio del front (Angular/`HttpClient`, solo lectura), este cliente también hace **escrituras** con la cabecera `Authorization: Token <token>`, envía un `User-Agent` identificable y respeta el límite de **1 petición/segundo** de la API.
- **Configuración por variables de entorno**: raíz de la API, usuario por defecto para las consultas, **token de usuario de ListenBrainz** para las escrituras y cadena de `User-Agent`. Nada hardcoded; el token nunca en el código ni en el repo.
- Tools agrupadas por dominio:
  - **Estadísticas (lectura)**: top de artistas, álbumes (releases) y grabaciones (recordings) por rango, actividad de escucha e historial de escuchas (`/1/stats/user/...`, `/1/user/{user}/listens`).
  - **Playlists**: listar las playlists de un usuario y las creadas para él, obtener una por su MBID, **crear** una playlist (JSPF, opcionalmente con grabaciones), añadir y quitar items, y borrar una playlist (`/1/user/{user}/playlists*`, `/1/playlist/*`).
  - **Favoritos ("loves")**: marcar love/hate o quitar la marca de una grabación, listar las grabaciones con love de un usuario y consultar el feedback de una lista de grabaciones (`/1/feedback/*`).
- **Degradación sin token**: si no hay `LISTENBRAINZ_TOKEN`, las tools de solo lectura (estadísticas, consultar playlists, listar loves) siguen disponibles; las de escritura (crear/editar playlists, marcar loves) se rechazan con un error claro que nombra la variable que falta.

## Capabilities

### New Capabilities

- `listenbrainz-mcp`: un conjunto de tools MCP que expone ListenBrainz a agentes —estadísticas de escucha (lectura), consulta y creación de playlists, y gestión de favoritos ("loves")— sobre el servidor MCP ya existente, con la raíz de la API, el usuario y el token de usuario externalizados y las escrituras protegidas por token.

### Modified Capabilities

<!-- Ninguna en sentido de requisito. Las tools de ListenBrainz se montan en el mismo
     McpServer que `kodi-mcp`, reutilizando su transporte HTTP/SSE y la protección del
     endpoint sin cambiar ninguno de sus requisitos. El front Angular y su repositorio
     de ListenBrainz (solo lectura) no se tocan. -->

## Impact

- **Código nuevo** (dentro de `mcp/`): cliente ListenBrainz en Node, su config por entorno y las tools agrupadas por dominio (estadísticas, playlists, favoritos), registradas en el server ya existente.
- **Reutiliza (sin modificar)**: el transporte HTTP/SSE, la protección por `MCP_TOKEN` y el arranque del `McpServer` del paquete `mcp/`.
- **No reutiliza**: `ListenBrainzHttpRepository`, `ListenBrainzConfigService` ni las entidades del dominio `listenbrainz` del front, atados a Angular/`HttpClient` y limitados a lectura. El MCP implementa su equivalente en Node, con escrituras.
- **Dependencias nuevas**: ninguna más allá de las ya presentes en `mcp/` (`@modelcontextprotocol/sdk`, `zod`); el cliente usa `fetch` nativo.
- **Red**: el MCP habla HTTPS con `api.listenbrainz.org`; los agentes hablan MCP con el servidor por HTTP/SSE.
- **Secreto**: se introduce un nuevo secreto por entorno, `LISTENBRAINZ_TOKEN`. No va al repo ni al código; sin él, solo funcionan las lecturas.
- **No toca**: el front Angular, su build ni su suite de tests.
