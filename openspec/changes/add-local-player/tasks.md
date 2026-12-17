# Tasks

## 1. Capa de dominio (`domains/local-player/domain/`)

- [x] 1.1 Definir las entidades del reproductor: `QueueItem` (pista reproducible con `songId`, `title`, `album`, `artists`, `duration`, `file`, `thumbnail`) y `PlaybackState` (estado de transporte discriminado `idle | loading | playing | paused | error`, posición, duración, volumen, índice actual); verificar con specs de factoría que un `Track` de `music/` mapea a `QueueItem`
- [x] 1.2 Definir el repositorio abstracto `StreamUrlResolver` con un único método de lectura `resolve(file: string): Observable<string>`; verificar que no declara ninguna operación de escritura

## 2. Capa de infraestructura (`domains/local-player/infrastructure/`)

- [x] 2.1 Implementar `StreamUrlResolver` vía `KodiRpcService` (`Files.PrepareDownload` sobre la ruta del archivo) y `KodiConfigService.httpBaseUrl`, reutilizando el patrón de `FileKodiRepository.getDownloadUrl`; verificar con spec (`HttpTesting`/stub de RPC) que compone la URL correcta y que solo emite la llamada de preparación (lectura)

## 3. Capa de aplicación (`domains/local-player/application/`)

- [x] 3.1 Crear `LocalPlayerFacade` que gestiona un único `HTMLAudioElement` y expone el estado por signals (cola, índice, estado de transporte, posición, duración, volumen); traducir los eventos del elemento (`timeupdate`, `loadedmetadata`, `ended`, `error`, `canplay`) a signals; verificar con spec zoneless (stub del elemento de audio, `ApplicationRef.tick`) las transiciones de estado
- [x] 3.2 Caso de uso de cola: añadir pistas/selección, reproducir una por índice resolviendo su URL bajo demanda, play/pausa, anterior/siguiente; verificar con spec que encolar sin nada sonando arranca la primera y que `ended` avanza a la siguiente
- [x] 3.3 Seek y volumen sobre el elemento de audio; verificar con spec que fijar posición y volumen actúa sobre el audio y refleja los signals
- [x] 3.4 Manejo de formato no reproducible: `canPlayType` cuando se conoce el MIME y el evento `error` del elemento marcan la pista como no reproducible y saltan a la siguiente si la hay; verificar con spec cada caso (sin transcodificación)

## 4. Integración con el sistema (MediaSession)

- [x] 4.1 Publicar `navigator.mediaSession.metadata` (título, artista, álbum, artwork si hay carátula) de la pista actual y registrar los handlers `play`, `pause`, `previoustrack`, `nexttrack`, degradando si la API no existe; verificar con spec (stub de `mediaSession`) que se publica y se limpia

## 5. Capa de presentación (`domains/local-player/presentation/`)

- [x] 5.1 Crear la **barra inferior** del reproductor local (standalone, OnPush, signals) con el patrón visual de la `.control-nav` del shell: info de pista (carátula/título/artista) + `app-transport-bar` (seek + anterior/play-pausa/siguiente con tiempo y duración) + volumen con `app-sound`; verificar en navegador la reproducción, el seek y el volumen
- [x] 5.2 Crear la vista de cola (lista ordenada, pista actual resaltada, reproducir una, quitar); verificar en navegador el avance y el salto manual
- [x] 5.3 Implementar el estado de error por pista (formato no reproducible, fallo de red) comunicándolo con claridad; verificar en navegador con una pista en formato no soportado
- [x] 5.4 Acción reutilizable "añadir al reproductor local" desde las vistas de álbum/artista/pista de `music/` (reutilizando sus casos de uso para obtener las pistas); verificar en navegador que encola desde la biblioteca
- [x] 5.5 Ocultar la barra del reproductor de Kodi en la ruta `/local-player` (shell, mecanismo por ruta como `/remote`); verificar que no se muestran dos barras
- [x] 5.6 Desacoplar `app-sound` a presentacional (output `muteToggle`, escala por input) y añadir silenciar en la facade/motor del reproductor local; verificar que el mando de Kodi sigue igual y que el local silencia/restaura

## 6. Navegación e integración

- [x] 6.1 Registrar la ruta `local-player` (lazy) y añadir la entrada de menú "Reproductor local" en el shell (`layout/`); registrar en `src/icons.ts` el icono de la entrada; verificar que navega a la sección y que el icono aparece
- [x] 6.2 Exponer el API público del dominio por su `index.ts`; verificar que la app compila importando solo desde el barrel del dominio

## 7. Verificación global

- [x] 7.1 Pasar `npm run build` y `npm test` (suite completa, zoneless); verificar que todo queda en verde y que no se emite ninguna operación de escritura hacia Kodi
- [ ] 7.2 Revisión manual en navegador: reproducir, encolar desde biblioteca, avance automático, anterior/siguiente, seek, volumen, controles del SO (MediaSession) y una pista en formato no soportado; confirmar que el reproductor de Kodi no se altera
