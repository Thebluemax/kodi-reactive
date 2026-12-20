# Tasks

## 1. Scaffolding del paquete `mcp/`

- [x] 1.1 Crear `mcp/package.json` (ESM, `engines.node >=18`) con deps `@modelcontextprotocol/sdk`, `express`, `zod` y devDeps `typescript`, `@types/express`, `@types/node`; verificar que `npm install` en `mcp/` termina sin error
- [x] 1.2 Crear `mcp/tsconfig.json` que compile `mcp/src/**` e incluya por ruta relativa `../src/app/shared/enums/methods.ts` y `../src/app/shared/utils/kodi-envelope.ts`; verificar con un `src/index.ts` mínimo que importa `Methods` y `unwrapKodiResult` que `npm run build` en `mcp/` compila
- [x] 1.3 Añadir scripts `build` y `start` al `package.json` del paquete; verificar que `npm run build` genera salida y `npm start` arranca el binario (aunque aún no haga nada)

## 2. Cliente Kodi en Node + config por entorno

- [x] 2.1 Crear `mcp/src/config.ts` que lea de entorno `KODI_URL`, `KODI_USER`, `KODI_PASS`, `MCP_HOST` (por defecto `127.0.0.1`), `MCP_PORT` y `MCP_TOKEN`; verificar con test/arranque que falta de `KODI_URL` o `MCP_TOKEN` aborta con un mensaje que nombra la variable que falta
- [x] 2.2 Crear `mcp/src/kodi-client.ts` (`POST` con `fetch` al `/jsonrpc`, contador de `id` propio, cabecera `Authorization` básica si hay credenciales, parámetro opcional de sufijo de URL para `?mediaplayer`), reutilizando `unwrapKodiResult`/`assertKodiOk`; verificar con test que compone la petición JSON-RPC correcta, que una respuesta con `error` lanza con mensaje y código de Kodi, y que el sufijo del mando va a la URL

## 3. Transporte HTTP/SSE del servidor MCP

- [x] 3.1 Crear `mcp/src/server.ts` que monte un `McpServer` sobre express con transporte Streamable HTTP/SSE (endpoint de conexión + endpoint de mensajes, sesiones por id); verificar con un cliente MCP que la conexión se establece y `tools/list` responde (solo la tool diagnóstica `kodi_ping`, sin tools de dominio todavía)
- [x] 3.2 Aplicar seguridad en el endpoint: bind a `MCP_HOST` (por defecto `127.0.0.1`) y rechazar conexiones sin `MCP_TOKEN` válido; verificar que una conexión con token válido se acepta, una sin token o con token incorrecto se rechaza, y que por defecto no escucha fuera de loopback. Comparar el token con un algoritmo de tiempo constante (`crypto.timingSafeEqual`) y avisar al arrancar si `MCP_TOKEN` es demasiado corto (observación de QA del grupo 2)

## 4. Tools de reproducción

- [x] 4.1 Implementar `mcp/src/tools/playback.ts` con tools de estado (`Player.GetActivePlayers`, `Player.GetItem`, `Player.GetProperties`, `Application.GetProperties`) y de transporte (play/pausa, stop, anterior, siguiente, volumen con `Application.SetVolume`), registradas en el server; verificar con test o con cliente MCP contra un Kodi/stub que el estado se devuelve estructurado y que cada orden emite el método JSON-RPC esperado

## 5. Tools de lectura de biblioteca

- [x] 5.1 Implementar `mcp/src/tools/library-read.ts` con tools de audio (`AudioLibrary.GetAlbums`, `GetArtists`, `GetSongs`, `GetGenres`) aceptando filtro y paginación; verificar que una búsqueda de álbumes devuelve items con sus identificadores
- [x] 5.2 Añadir a `library-read.ts` las tools de vídeo (`VideoLibrary.GetMovies`, `GetTVShows`, `GetSeasons`, `GetEpisodes`, `GetGenres`) con filtro y paginación; verificar que una página de películas devuelve items y el total

## 6. Tools de cola y reproducción de items

- [x] 6.1 Implementar `mcp/src/tools/queue.ts` con tool de reproducir item por identificador (`Player.Open`); verificar que reproducir por `albumid`/`movieid` emite el `Player.Open` correcto
- [x] 6.2 Añadir a `queue.ts` las tools de playlist (`Playlist.Add`, `Playlist.Clear`, `Playlist.Remove`); verificar que encolar una canción emite el `Playlist.Add` esperado y que vaciar/quitar funcionan

## 7. Tools de mando a distancia

- [x] 7.1 Implementar `mcp/src/tools/remote.ts` con tools de `Input.*` (arriba, abajo, izquierda, derecha, seleccionar, atrás, inicio, menú contextual, info) usando el sufijo `?mediaplayer`; verificar que cada tool emite la acción de `Input` correcta por el canal del mando

## 8. Tools de mantenimiento de biblioteca

- [x] 8.1 Implementar `mcp/src/tools/maintenance.ts` con tools de escaneo y limpieza de audio y vídeo (`AudioLibrary.Scan/Clean`, `VideoLibrary.Scan/Clean`), exigiendo `confirm: true` para las limpiezas por ser la única operación que puede perder datos; verificar que cada tool emite el método de mantenimiento esperado, que limpiar sin confirmación no llega a Kodi y que el esquema que ve el agente marca `confirm` como obligatorio solo en las limpiezas

## 9. Documentación

- [ ] 9.1 Crear `mcp/README.md` con variables de entorno, cómo arrancar el servidor y un ejemplo de configuración de cliente MCP (incluida la nota de seguridad: loopback por defecto, token, TLS por proxy si se expone en red); verificar que las variables y comandos documentados coinciden con los del código

## 10. Verificación global

- [ ] 10.1 Pasar `npm run build` y los tests del paquete `mcp/` en verde; verificar que el front Angular (`npm run build` y `npm test` en la raíz) sigue sin afectarse
- [ ] 10.2 Revisión manual del operador (QA): conectar un agente al servidor MCP contra una instancia real de Kodi y ejercitar al menos una tool de cada grupo (reproducción, biblioteca, cola, mando, mantenimiento); confirmar efecto en Kodi y rechazo de conexión sin token

## 11. Favoritos

- [x] 11.1 Implementar `mcp/src/tools/favourites.ts` con `kodi_list_favourites` (`Favourites.GetFavourites`), `kodi_favourite_current` y `kodi_unfavourite_current` (ambas sobre `Favourites.AddFavourite`, que en Kodi es un interruptor: se comprueba el estado antes de escribir y se verifica el resultado después); verificar con tests contra un Kodi falso con estado que imita el interruptor que marcar guarda título, ruta y carátula, que marcar algo ya favorito o quitar algo que no lo es no escribe, que sin reproducción activa o sin ruta no se escribe nada, que un Kodi que acepta sin aplicar produce un error y que con cero favoritos el listado sale vacío
- [ ] 11.2 Verificación en vivo del operador contra un Kodi real: marcar lo que suena, comprobar que aparece en `kodi_list_favourites` y en la lista de favoritos de Kodi, volver a marcarlo (no debe quitarlo) y quitarlo con `kodi_unfavourite_current`
