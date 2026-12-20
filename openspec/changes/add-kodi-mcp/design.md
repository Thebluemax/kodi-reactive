# Design

## Context

Ver `proposal.md` — Why. Kodi expone JSON-RPC por su webserver HTTP (`/jsonrpc`, por defecto puerto 8080) y acepta parámetros por nombre y por posición. El front Angular ya lo consume vía `KodiRpcService`, pero ese código está atado a la DI de Angular, `HttpClient` y `window.location`, así que no sirve en Node. Dos ficheros del front SÍ son puros y reutilizables: `src/app/shared/enums/methods.ts` (enum `Methods`) y `src/app/shared/utils/kodi-envelope.ts` (`unwrapKodiResult`/`assertKodiOk`, que leen el error que Kodi devuelve con HTTP 200 dentro del cuerpo). El mando usa un canal distinto: el mismo `/jsonrpc` con el sufijo de URL `?mediaplayer`.

## Goals / Non-Goals

**Goals:**

- Un paquete `mcp/` autocontenido que arranca un servidor MCP y traduce invocaciones de tools a JSON-RPC de Kodi.
- Reutilizar `Methods` y `kodi-envelope` del front sin duplicarlos ni modificarlos.
- Configuración y credenciales 100% por entorno; endpoint protegido por token; bind a loopback por defecto.

**Non-Goals:**

- No se publica como add-on de Kodi (eso es el front; el MCP es una herramienta para operadores/agentes).
- No sustituye al front ni comparte su runtime; no se integra en su build ni en su suite de tests.
- No cubre el canal WebSocket de eventos en tiempo real de Kodi en esta versión (las tools son petición/respuesta); los eventos pueden venir después.

## Decisions

### 1. Paquete dentro del repo, build independiente

`mcp/` con su propio `package.json` y `tsconfig.json`. El `tsconfig` incluye los dos ficheros puros del front por ruta relativa (`../src/app/shared/...`) para reutilizar `Methods` y el envelope sin copiarlos. Alternativa descartada: repo separado — duplicaría el conocimiento del protocolo y el enum se desincronizaría.

### 2. Cliente Kodi propio en Node

Un `KodiClient` que hace `POST` con `fetch` (nativo en Node ≥18) al `/jsonrpc`, con un contador de `id` propio, auth básica por cabecera `Authorization` si hay credenciales, y un parámetro opcional de sufijo de URL para el mando (`?mediaplayer`). Pasa la respuesta por `unwrapKodiResult`/`assertKodiOk` reutilizados. Es el equivalente Node de `KodiRpcService` (mismas garantías: numeración única, lectura del error del sobre).

### 3. Transporte HTTP/SSE sobre express

Se monta un `McpServer` sobre express gestionando sesiones por id. El SDK marca `SSEServerTransport` (el SSE clásico de dos endpoints) como `@deprecated`; su sucesor es `StreamableHTTPServerTransport`, que es HTTP con streaming SSE servidor→cliente. Se usa este último para no introducir deuda técnica, con el helper `createMcpExpressApp` (añade protección anti DNS-rebinding en loopback por defecto). Sigue siendo "HTTP/SSE" en espíritu. Alternativa descartada para v1: stdio — el operador pidió HTTP/SSE para permitir agentes remotos.

### 4. Tools agrupadas por dominio, validadas con zod

Una carpeta por grupo (`tools/playback.ts`, `library-read.ts`, `queue.ts`, `remote.ts`, `maintenance.ts`). Cada tool declara su entrada con `zod` y delega en `KodiClient`. Los identificadores que devuelven las tools de lectura (albumid, movieid, songid…) son los que consumen las de cola/reproducción, igual que en el front.

### 5. Seguridad por configuración, no por código

- **Bind**: `MCP_HOST` por defecto `127.0.0.1`. Abrir a `0.0.0.0` es una decisión explícita del operador.
- **Token**: `MCP_TOKEN` obligatorio; el servidor rechaza toda conexión sin él. Sin token configurado, no arranca.
- **Credenciales de Kodi**: `KODI_URL`, `KODI_USER`, `KODI_PASS` por entorno. Nunca en el código ni en el repo.

## Risks / Trade-offs

- **Token en claro sobre HTTP** → mitigación: bind a loopback por defecto; documentar que exponer en red requiere poner un proxy TLS delante. No se implementa TLS en el propio servidor en v1.
- **Reutilizar ficheros del front por ruta relativa acopla el `tsconfig` del paquete al layout del front** → mitigación: son dos ficheros puros y estables; si se mueven, el build del paquete falla de inmediato (señal clara), no en silencio.
- **Las órdenes a Kodi (`Scan`, `Clean`, abrir reproducción) tienen efecto real inmediato** → mitigación: descripciones de tool claras sobre su efecto; son las mismas operaciones que ya hace el front, sin añadir destructivas nuevas.
- **`fetch` nativo exige Node ≥18** → mitigación: fijar `engines` en el `package.json` del paquete.
- **El Map de sesiones del transporte no tiene TTL ni cota** → mitigación actual: loopback + token + un solo agente. Si algún día se expone fuera de loopback, un cliente que mande `initialize` y desaparezca sin `DELETE` podría dejar transportes acumulados (fuga/DoS de memoria): añadir entonces un TTL de sesión inactiva o una cota máxima (observación de QA del grupo 3, endurecimiento futuro).

## Migration Plan

Paquete nuevo y aislado: no hay migración de datos ni despliegue acoplado al front. Se añade `mcp/`, se instalan sus deps allí, y se arranca con su script. Retirarlo es borrar la carpeta; no deja rastro en el front.
