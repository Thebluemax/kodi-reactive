# Proposal

## Why

Hoy el único cliente de Kodi es la app Angular: controla Kodi una persona, a mano, desde el navegador. No hay forma de que un agente de IA controle Kodi de forma programática (reproducir, buscar en la biblioteca, mover el mando, mantener). El protocolo JSON-RPC de Kodi ya expone todo eso; falta un puente que lo presente como herramientas (tools) que un agente pueda invocar.

## What Changes

- Nuevo paquete `mcp/` dentro del repo: un servidor **MCP (Model Context Protocol)** en TypeScript (`@modelcontextprotocol/sdk`) que expone el JSON-RPC de Kodi como tools para agentes.
- **Transporte HTTP/SSE** sobre express: el servidor escucha en un puerto y los agentes se conectan por el endpoint MCP.
- **Cliente Kodi propio de Node**: hace `POST` al `/jsonrpc` de Kodi con `fetch` (no usa Angular, `HttpClient` ni `window.location`). Reutiliza los ficheros puros del front `src/app/shared/enums/methods.ts` (enum `Methods`) y `src/app/shared/utils/kodi-envelope.ts` (lectura de errores que Kodi devuelve con HTTP 200 en el cuerpo).
- **Configuración por variables de entorno**: host/puerto/credenciales de Kodi, dirección y puerto de escucha del MCP, y el token del endpoint. Nada hardcoded.
- Tools de alcance completo, agrupadas por dominio:
  - **Reproducción**: estado actual, play/pausa/stop, anterior/siguiente, volumen (`Player.*`, `Application.*`).
  - **Biblioteca (lectura)**: listar/buscar álbumes, artistas, canciones, géneros, películas y series (`AudioLibrary.Get*`, `VideoLibrary.Get*`).
  - **Cola y abrir item**: reproducir un item de biblioteca y gestionar la playlist (`Player.Open`, `Playlist.Add/Clear/Remove`).
  - **Mando a distancia**: navegación y acciones del mando (`Input.*`, con el sufijo de URL `?mediaplayer`).
  - **Mantenimiento**: escanear y limpiar biblioteca de audio y vídeo (`AudioLibrary.Scan/Clean`, `VideoLibrary.Scan/Clean`).
- **Seguridad** (el transporte expone control de Kodi por red): bind por defecto a `127.0.0.1`, token obligatorio en el endpoint MCP, y auth básica de Kodi (usuario/contraseña) tomada del entorno.

## Capabilities

### New Capabilities

- `kodi-mcp`: un servidor MCP que expone el control de Kodi (reproducción, lectura de biblioteca, cola, mando y mantenimiento) como tools para agentes, sobre transporte HTTP/SSE, con configuración y credenciales externalizadas y el endpoint protegido.

### Modified Capabilities

<!-- Ninguna. El servidor MCP es un paquete nuevo e independiente; no cambia ningún
     requisito de las capacidades existentes del front. Reutiliza dos ficheros puros
     (enum Methods y utilidad de envelope) sin alterar su comportamiento. -->

## Impact

- **Código nuevo**: paquete `mcp/` con su propio `package.json`, `tsconfig.json`, cliente Kodi, config por entorno, servidor MCP (HTTP/SSE) y las tools agrupadas por dominio.
- **Reutiliza (sin modificar)**: `src/app/shared/enums/methods.ts` y `src/app/shared/utils/kodi-envelope.ts`, ambos puros (cero dependencias de Angular), vía el `tsconfig` del paquete.
- **No reutiliza**: `KodiRpcService`, `KodiConfigService`, los repositorios ni `InputKodiRepository`, atados a la DI de Angular, `HttpClient` y `window.location`. El MCP implementa su equivalente en Node.
- **Dependencias nuevas** (aisladas en `mcp/`): `@modelcontextprotocol/sdk`, `express`, `zod`. No afectan al build del front.
- **Red**: el MCP habla JSON-RPC con el webserver de Kodi; los agentes hablan MCP con el servidor por HTTP/SSE.
- **No toca**: el front Angular, su build ni su suite de tests. Son dos artefactos independientes en el mismo repo.
