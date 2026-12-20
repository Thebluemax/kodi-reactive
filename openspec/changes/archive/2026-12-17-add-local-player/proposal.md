# Proposal

## Why

Hoy toda la reproducción ocurre en Kodi: la app es un mando a distancia. A veces se quiere escuchar la música de la biblioteca **en el propio dispositivo que corre la app** (auriculares del móvil, el portátil, en otra habitación) sin tocar lo que suena en el salón. Falta un reproductor que suene en el navegador.

## What Changes

- Nueva sección **"Reproductor local"**: reproduce pistas de la biblioteca musical de Kodi en el navegador con `<audio>` HTML5, independiente del reproductor de Kodi.
- Reutiliza el navegador de biblioteca musical existente (`domains/music/`) para elegir álbumes/artistas/pistas y **encolarlas** en el reproductor local.
- Cola propia con controles play/pausa, anterior/siguiente, seek y volumen; integración con la **MediaSession API** (metadata y controles del SO/pantalla de bloqueo).
- Presenta los controles en una **barra inferior** con el patrón visual de la barra del shell; en la ruta del reproductor local se oculta la barra del reproductor de Kodi para no mostrar dos a la vez. Reutiliza `app-sound` de `music/`, desacoplándolo a presentacional (sin cambiar el volumen de Kodi), e incorpora silenciar en el reproductor local.
- Resuelve una URL HTTP reproducible por pista vía JSON-RPC `Files.PrepareDownload` sobre `Track.file`, colgada del webserver HTTP de Kodi (mismo patrón que `getDownloadUrl` del dominio `files`). Sin UPnP (el navegador no puede hacer SSDP/DLNA).
- Gestiona **formatos no reproducibles** por el navegador (ALAC/DSD y otros): estado de error por pista y salto a la siguiente; sin transcodificación.
- Nueva ruta y entrada de menú "Reproductor local" en el shell (`layout/`).

## Capabilities

### New Capabilities

- `local-player`: reproducir en el navegador pistas de la biblioteca de Kodi, con cola, controles de transporte, integración MediaSession y manejo de formatos no soportados.

### Modified Capabilities

<!-- Ninguna: no cambian requisitos de capacidades existentes. El navegador de
     biblioteca se reutiliza tal cual (se le añade una acción de encolado desde
     presentación, sin cambiar su comportamiento especificado). -->

## Impact

- **Código nuevo**: dominio DDD `src/app/domains/local-player/` con las cuatro capas.
- **Reutiliza**: `KodiRpcService` (`Files.PrepareDownload`), `KodiConfigService.httpBaseUrl` para componer la URL de streaming, y el dominio `music/` para la navegación de biblioteca y la entidad `Track` (`file`, `songId`, `title`, `album`, `artists`, `duration`, `thumbnail`).
- **Red**: peticiones de audio al webserver HTTP de Kodi. En producción, mismo origen (el add-on lo sirve Kodi); en desarrollo, por `ops/proxy.js`.
- **Navegación**: nueva ruta lazy + entrada de menú en `layout/`.
- **Sin dependencias nuevas de paquetes**: `<audio>`, MediaSession, signals y componentes standalone ya en uso.
- **Toca ligeramente**: `layout/` (ocultar la barra de Kodi por ruta) y `music/player` (`app-sound` pasa a presentacional, mismo comportamiento para Kodi).
- **No toca**: el canal WebSocket ni el reproductor/cola de Kodi; son dos reproductores distintos.
