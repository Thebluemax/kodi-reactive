# Design

## Context

La app es hoy un mando de Kodi: ordena la reproducción por JSON-RPC y escucha estado por WebSocket. No hay salida de audio en el propio navegador. La biblioteca musical ya se navega en `domains/music/` (álbum, artista, género, pista, lista) y la entidad `Track` incluye la ruta del archivo (`file`) y `songId`, `title`, `album`, `artists`, `duration`, `thumbnail`.

El dominio `files/` ya resuelve URLs de descarga: `FileKodiRepository.getDownloadUrl(path)` llama a `Files.PrepareDownload` y compone `${KodiConfigService.httpBaseUrl}/<ruta relativa>`. `httpBaseUrl` se deriva de `window.location` en producción (el add-on lo sirve el propio webserver de Kodi, mismo origen) y del entorno en desarrollo. Ese es exactamente el mecanismo que necesita el reproductor local.

Restricciones: Angular 20 **zoneless** (sin `zone.js`), Ionic 8 standalone, OnPush + signals. Tests sin `zone.js/testing` (efectos vía `ApplicationRef.tick()`, stubs con signals).

## Goals / Non-Goals

**Goals:**

- Reproducir audio de la biblioteca de Kodi en el navegador con `<audio>` HTML5.
- Cola propia con play/pausa, anterior/siguiente, seek, volumen.
- Integración con la MediaSession API (metadatos y controles del SO).
- Reutilizar la navegación de biblioteca existente para encolar.
- Degradar con gracia ante formatos no reproducibles.

**Non-Goals:**

- UPnP/DLNA: el navegador no puede hacer SSDP ni consumir el servidor DLNA de Kodi; aun con UPnP se acabaría necesitando una URL HTTP. Fuera de alcance.
- Transcodificación (ni en cliente ni pidiéndosela a Kodi).
- Tocar el reproductor/cola de Kodi o el canal WebSocket.
- Sincronizar la cola local con la de Kodi: son dos reproductores distintos.
- Vídeo.

## Decisions

### D1. Fuente de audio: URL HTTP de Kodi vía `Files.PrepareDownload`

Por cada pista a reproducir se resuelve su URL con `Files.PrepareDownload` sobre `Track.file` y se cuelga de `KodiConfigService.httpBaseUrl`, igual que `getDownloadUrl` en `files/`. Se reutiliza ese patrón (repositorio propio del dominio que inyecta `KodiRpcService` y `KodiConfigService`; no se habla JSON-RPC desde presentación). En producción es mismo origen (sin CORS); en desarrollo, por `ops/proxy.js`. La URL se resuelve **bajo demanda** al llegar a cada pista (no se precalcula toda la cola), para no disparar llamadas innecesarias.

### D2. Elemento de audio y estado reactivo

Un único `HTMLAudioElement` gestionado por el dominio. El facade mantiene el estado por signals: cola (`QueueItem[]`), índice actual, estado de transporte (`idle | loading | playing | paused | error`), posición y duración, volumen. Los eventos del elemento (`timeupdate`, `ended`, `error`, `loadedmetadata`, `canplay`) se traducen a actualizaciones de signals. El avance automático se dispara en `ended`. Al ser imperativo (como Chart.js en `listenbrainz`), encaja con zoneless: la escritura de signals desde los listeners actualiza la vista OnPush.

### D3. Detección de formato no soportado

Antes o al cargar una pista se consulta `audio.canPlayType(mime)` cuando se conoce el MIME; si no, el evento `error`/`stalled` del elemento marca la pista como `unplayable`. En ambos casos el estado pasa a error de pista y, si hay siguiente en la cola, se salta automáticamente. No hay transcodificación: se documenta que ciertos formatos (ALAC, DSD y otros) pueden no sonar según el navegador. El MIME puede tomarse del tipo de archivo o consultarse al listar; si no se conoce, se intenta reproducir y se reacciona al error.

### D4. MediaSession API

Cuando `navigator.mediaSession` existe, se publica `metadata` (título, artista, álbum, artwork con el `thumbnail`/carátula si se puede resolver una URL) y se registran los handlers `play`, `pause`, `previoustrack`, `nexttrack`. Se degrada silenciosamente si la API no está.

### D5. Encolado desde la biblioteca

El dominio `local-player` expone en presentación una acción "añadir al reproductor local" reutilizable desde las vistas de álbum/artista/pista de `music/`. La navegación de biblioteca no cambia su comportamiento especificado: solo se le añade un punto de entrada que llama al facade del reproductor local con las pistas seleccionadas. La obtención de las pistas de un álbum/artista reutiliza los casos de uso de `music/` ya existentes.

### D6. Arquitectura DDD

Nuevo dominio `src/app/domains/local-player/`:

- `domain/`: entidades `QueueItem`/pista reproducible y `PlaybackState`; repositorio abstracto `StreamUrlResolver` (resolver URL por `Track.file`).
- `application/`: casos de uso (resolver URL, construir cola desde selección) y `LocalPlayerFacade` con el estado por signals y el control del `HTMLAudioElement`.
- `infrastructure/`: repositorio que implementa `StreamUrlResolver` vía `KodiRpcService` (`Files.PrepareDownload`) + `KodiConfigService.httpBaseUrl`.
- `presentation/`: componentes standalone OnPush (barra/reproductor, vista de cola) + la acción de encolado reutilizable, ruta lazy y barrel `index.ts`.

Ruta lazy `local-player` y entrada de menú "Reproductor local" en `layout/`.

### D7. Presentación: barra inferior propia y reutilización del volumen

La vista del reproductor local presenta sus controles en una **barra inferior** con el mismo patrón visual que la `.control-nav` del shell (info de pista + transporte + volumen), en lugar de controles sueltos en el cuerpo; el cuerpo queda para la cabecera y la tabla de cola. Para no mostrar dos barras de transporte a la vez, en la ruta `/local-player` el shell **oculta la barra del reproductor de Kodi**, con el mismo mecanismo por ruta que ya usa para `/remote` (`isRemoteActive`).

El control de volumen reutiliza `app-sound` de `music/player`. Para compartirlo entre el mando de Kodi y el reproductor local se **desacopla a presentacional**: deja de inyectar `ToggleMuteUseCase` y emite `muteToggle` por output (cada contenedor lo cablea a su acción), y acepta la escala por input (0–1 local, 0–100 Kodi) para que el icono funcione en ambos. El reproductor local gana **silenciar** en su facade/motor (guardar y restaurar el volumen previo), sin tocar el volumen de Kodi. El transporte sigue con el `app-transport-bar` presentacional ya existente.

## Risks / Trade-offs

- **Formatos no reproducibles** → el navegador no decodifica todo (ALAC/DSD y otros). Mitigación (D3): detección por `canPlayType`/evento `error`, estado de pista no reproducible y salto a la siguiente; se documenta que no hay transcodificación.
- **Base HTTP de Kodi en desarrollo** → fuera de producción el audio pasa por `ops/proxy.js`; hay que confirmar que el proxy reenvía las URLs de media de Kodi (rango/`Range` para seek). Si el seek por HTTP `Range` no funciona vía proxy, el seek podría degradarse en desarrollo pero no en producción (mismo origen).
- **Autenticación del webserver de Kodi** → si el usuario protege el HTTP de Kodi con usuario/contraseña, las URLs de media podrían requerir credenciales; se trata como error de reproducción y se documenta como limitación inicial.
- **Dos reproductores a la vez** → local y Kodi pueden sonar simultáneamente (es intencionado), pero puede confundir; la UI debe dejar claro que el reproductor local es independiente.
- **Rendimiento/memoria** → un solo `HTMLAudioElement` reutilizado; no se crean elementos por pista.
