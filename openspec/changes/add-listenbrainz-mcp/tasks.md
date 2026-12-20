# Tasks

## 1. Configuración de ListenBrainz por entorno

- [ ] 1.1 Añadir a la config del paquete `mcp/` la lectura de `LISTENBRAINZ_API_URL` (por defecto `https://api.listenbrainz.org`), `LISTENBRAINZ_USER`, `LISTENBRAINZ_TOKEN` (opcional) y `LISTENBRAINZ_USER_AGENT`; verificar con test que los valores se leen del entorno, que el defecto de la URL se aplica y que el token ausente deja la config válida (sin abortar el arranque)

## 2. Cliente ListenBrainz en Node

- [ ] 2.1 Crear `mcp/src/listenbrainz-client.ts` con `fetch`: GET para lecturas, POST con `Content-Type: application/json` para escrituras, cabecera `Authorization: Token <token>` solo en escrituras, `User-Agent` identificable en toda petición; verificar con test que una lectura no manda `Authorization`, que una escritura sí lo manda, y que toda petición lleva `User-Agent`
- [ ] 2.2 Añadir al cliente el throttle a 1 petición/segundo respetando `X-RateLimit-Reset-In`, y el mapeo de `204 No Content` a `null` en estadísticas; verificar con test que dos llamadas seguidas respetan el intervalo y que un 204 se traduce a `null`
- [ ] 2.3 Hacer que las operaciones de escritura fallen con un error claro que nombre `LISTENBRAINZ_TOKEN` cuando no hay token; verificar con test que invocar una escritura sin token lanza ese error y no emite ninguna petición HTTP

## 3. Tools de estadísticas (lectura)

- [ ] 3.1 Implementar `mcp/src/tools/listenbrainz/stats.ts` con tools de top de artistas, releases y recordings por `range`, actividad de escucha e historial de escuchas (paginado por `max_ts`), usando `LISTENBRAINZ_USER` por defecto y permitiendo sobrescribir el usuario por argumento; verificar con test/stub que cada tool pega al endpoint correcto, devuelve resultados estructurados y que un rango aún no calculado (204) se reporta como "sin datos" en vez de error

## 4. Tools de playlists

- [ ] 4.1 Implementar `mcp/src/tools/listenbrainz/playlists.ts` con las tools de consulta: listar las playlists de un usuario, listar las creadas para él y obtener una playlist por su MBID; verificar que devuelven los items con su `playlist_mbid` y metadatos para usarlos en otras tools
- [ ] 4.2 Añadir la tool de **crear** playlist (`POST /1/playlist/create`, JSPF con título y grabaciones opcionales por MBID), que exige token; verificar con test que compone el JSPF correcto, manda el token y devuelve el MBID de la playlist creada
- [ ] 4.3 Añadir las tools de añadir item(s) (`/item/add`), quitar item(s) por índice (`/item/delete`, body `{ index, count }`) y borrar la playlist (`/delete`), todas con token; verificar que cada una emite el POST esperado y que sin token fallan con el error de token

## 5. Tools de favoritos ("loves")

- [ ] 5.1 Implementar `mcp/src/tools/listenbrainz/feedback.ts` con la tool de marcar feedback sobre un recording MBID (`score` 1=love, -1=hate, 0=quitar), que exige token; verificar con test que cada valor de `score` emite el `recording-feedback` correcto y que sin token falla con el error de token
- [ ] 5.2 Añadir las tools de lectura de feedback: listar las grabaciones con love de un usuario (filtro por `score`, paginado) y consultar el feedback de una lista de grabaciones (lote ≤ ~75 MBIDs); verificar que devuelven el score por grabación y que un lote grande se divide o se rechaza con un mensaje claro

## 6. Registro en el servidor MCP

- [ ] 6.1 Registrar los tres grupos de tools de ListenBrainz en el `McpServer` existente, junto a las de Kodi; verificar con un cliente MCP que `tools/list` incluye las tools de estadísticas, playlists y favoritos, cada una con nombre, descripción y esquema de entrada

## 7. Documentación

- [ ] 7.1 Ampliar `mcp/README.md` con las variables de ListenBrainz (`LISTENBRAINZ_API_URL`, `LISTENBRAINZ_USER`, `LISTENBRAINZ_TOKEN`, `LISTENBRAINZ_USER_AGENT`), la nota de que sin token solo hay lecturas, el límite de 1 req/s y de dónde sacar el token; verificar que las variables y el comportamiento documentados coinciden con el código

## 8. Verificación global

- [ ] 8.1 Pasar `npm run build` y los tests del paquete `mcp/` en verde; verificar que el front Angular (`npm run build` y `npm test` en la raíz) sigue sin afectarse
- [ ] 8.2 Revisión manual del operador (QA): conectar un agente al servidor MCP contra una cuenta real de ListenBrainz y ejercitar al menos una tool de cada grupo —leer estadísticas, consultar y crear una playlist, marcar y listar un love—; confirmar el efecto en ListenBrainz, la degradación a solo lectura sin token y el rechazo de escrituras sin token
