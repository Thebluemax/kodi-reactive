# kodi-reactive-mcp

Servidor [MCP](https://modelcontextprotocol.io) que expone el control de Kodi como *tools* para agentes de IA: reproducción, biblioteca, cola, mando a distancia, favoritos y mantenimiento. Habla JSON-RPC con el servidor web de Kodi y sirve MCP por HTTP (Streamable HTTP, con streaming SSE). Además, ofrece tools de [ListenBrainz](https://listenbrainz.org) (estadísticas de escucha, playlists y favoritos), que son opcionales.

Vive en el mismo repositorio que el frontend, pero es un paquete independiente: corre en Node, no en Angular, y tiene su propio `package.json`. Reutiliza por ruta relativa dos ficheros puros del frontend (`src/app/shared/enums/methods.ts` y `src/app/shared/utils/kodi-envelope.ts`).

## Requisitos

- Node.js 18 o superior.
- Una instancia de Kodi con el servidor web activado (control remoto por HTTP).

## Puesta en marcha

```bash
cd mcp
npm install
npm run build

KODI_URL=http://192.168.1.10:8080/jsonrpc \
MCP_TOKEN=un-token-largo-y-aleatorio \
npm start
```

Al arrancar, el servidor escribe la dirección donde escucha:

```text
kodi-reactive-mcp escuchando en http://127.0.0.1:3000/mcp
```

Si falta una variable obligatoria, no arranca y dice cuál (por ejemplo: `Falta la variable de entorno obligatoria MCP_TOKEN`).

## Variables de entorno

| Variable | Obligatoria | Por defecto | Qué hace |
|---|---|---|---|
| `KODI_URL` | sí | — | URL completa del endpoint JSON-RPC de Kodi, p. ej. `http://192.168.1.10:8080/jsonrpc`. Se valida al arrancar. |
| `MCP_TOKEN` | sí | — | Token que debe presentar el agente en cada conexión. Se avisa al arrancar si tiene menos de 16 caracteres. |
| `KODI_USER` | no | — | Usuario de la autenticación básica de Kodi. |
| `KODI_PASS` | no | — | Contraseña de la autenticación básica. Solo se usa si hay `KODI_USER`: sin usuario no se envía autenticación. |
| `MCP_HOST` | no | `127.0.0.1` | Interfaz en la que escucha el servidor MCP. |
| `MCP_PORT` | no | `3000` | Puerto de escucha (1–65535). |
| `MCP_CORS_ORIGINS` | no | — | Orígenes de navegador autorizados a usar el servidor, separados por comas, p. ej. `http://localhost:4200,http://192.168.1.10:8080`. Sin ruta; el comodín `*` no se admite. Con un valor no válido el servidor no arranca. Ver [Usarlo desde un navegador](#usarlo-desde-un-navegador-cors).

Cada petición a Kodi tiene un límite de 10 segundos; si Kodi no responde, la tool devuelve un error de tiempo de espera en lugar de quedarse colgada. Ese límite no se configura por entorno.

### Variables de ListenBrainz (opcionales)

Las tools de ListenBrainz se registran siempre, pero no hace falta configurar nada para que el servidor arranque: sin estas variables, las lecturas funcionan con los valores por defecto y las escrituras se rechazan.

| Variable | Por defecto | Qué hace |
|---|---|---|
| `LISTENBRAINZ_USER` | — | Usuario por defecto de las consultas. Cada tool de lectura acepta además un argumento `user` que lo sobrescribe; sin ninguno de los dos, la tool devuelve un error que nombra esta variable. |
| `LISTENBRAINZ_TOKEN` | — | Token de usuario de ListenBrainz. **Solo se necesita para escribir** (crear o modificar playlists, marcar *loves*). Sin él, las escrituras fallan nombrando esta variable y sin enviar ninguna petición. |
| `LISTENBRAINZ_API_URL` | `https://api.listenbrainz.org` | Raíz de la API. Se valida como URL al arrancar. |
| `LISTENBRAINZ_USER_AGENT` | `kodi-reactive-mcp/1.0.0` | `User-Agent` de todas las peticiones. ListenBrainz exige uno válido (puede bloquear los que no lo sean) con el formato `Aplicación/versión ( contacto )`; conviene sobrescribirlo añadiendo una URL o un correo de contacto, p. ej. `kodi-reactive-mcp/1.0.0 ( https://ejemplo.org )`. |

**De dónde sacar el token:** inicia sesión en [listenbrainz.org](https://listenbrainz.org) y abre [listenbrainz.org/settings](https://listenbrainz.org/settings/): ahí aparece el *User Token* (y se puede regenerar). El servidor lo envía como `Authorization: Token <token>`, solo en las escrituras.

**Límite de peticiones:** ListenBrainz admite como máximo una llamada por segundo. El servidor espacia sus peticiones al menos un segundo y respeta la cabecera `X-RateLimit-Reset-In` que devuelve la API; el espaciado es común a todas las sesiones de agente. Una ráfaga larga (por ejemplo, añadir muchas canciones una a una) será lenta por diseño. Cada petición tiene además un límite de 10 segundos.

## Conectar un agente

El endpoint es `http://<MCP_HOST>:<MCP_PORT>/mcp` y exige la cabecera `Authorization: Bearer <MCP_TOKEN>`. Sin ella (o con otro token) responde `401`.

Con Claude Code:

```bash
claude mcp add --transport http kodi http://127.0.0.1:3000/mcp \
  --header "Authorization: Bearer un-token-largo-y-aleatorio"
```

O con un `.mcp.json`:

```json
{
  "mcpServers": {
    "kodi": {
      "type": "http",
      "url": "http://127.0.0.1:3000/mcp",
      "headers": {
        "Authorization": "Bearer un-token-largo-y-aleatorio"
      }
    }
  }
}
```

El token es una credencial: no lo subas al repositorio. Con `claude mcp add` puedes elegir dónde se guarda con `--scope` (`local`, `user` o `project`); `project` escribe un `.mcp.json` que se suele commitear, así que prefiere `local` o `user`.

## Usarlo desde un navegador (CORS)

Un navegador solo deja que una página lea las respuestas de otro origen si el servidor las autoriza. Por defecto este servidor no autoriza ninguno: un agente de terminal o de escritorio funciona igual, pero una app web (como el asistente de la app Angular) no podría llamarlo.

**Del lado de este servidor.** Lista el origen de la app en `MCP_CORS_ORIGINS`. El origen es el esquema, el host y el puerto de la dirección desde la que abres la app (sin ruta): en desarrollo, `http://localhost:4200`; en producción, el del add-on servido por Kodi, p. ej. `http://192.168.1.10:8080`.

```bash
MCP_CORS_ORIGINS=http://localhost:4200,http://192.168.1.10:8080 \
KODI_URL=http://192.168.1.10:8080/jsonrpc \
MCP_TOKEN=un-token-largo-y-aleatorio \
MCP_HOST=0.0.0.0 \
npm start
```

Qué hace y qué no:

- Responde solo a los orígenes listados, **reflejando el origen exacto** (nunca `*`). Para cualquier otro, o si la petición no trae cabecera `Origin`, no añade ninguna cabecera de CORS.
- **El token sigue siendo obligatorio.** Estar en la lista no sustituye a `Authorization: Bearer`. Eso sí, un `401` de un origen listado también lleva las cabeceras de CORS, para que la página pueda leerlo y avisar de «token no válido» en lugar de un fallo de red genérico. El *preflight* (la petición `OPTIONS` previa del navegador, que no lleva token) se responde sin exigirlo.
- Autoriza los métodos `GET`, `POST`, `DELETE` y `OPTIONS` y las cabeceras `Authorization`, `Content-Type`, `Mcp-Session-Id`, `Mcp-Protocol-Version` y `Last-Event-ID`, y expone `Mcp-Session-Id`, sin la cual el cliente MCP del navegador no puede continuar su sesión.
- Sin `MCP_CORS_ORIGINS`, el comportamiento es el de siempre.

**El servidor tiene que ser alcanzable desde el dispositivo del navegador.** Con el valor por defecto (`MCP_HOST=127.0.0.1`) solo lo ve la propia máquina; si abres la app desde otro equipo o desde el móvil, escucha en una interfaz de la red (`MCP_HOST=0.0.0.0` o la IP de la red local). Lee antes [Seguridad](#seguridad): el token viaja en claro por HTTP.

**Del lado de Ollama**, si la app llama directamente a Ollama, también hay que permitirle el origen. Por defecto Ollama acepta los orígenes de `localhost` (por eso el desarrollo funciona) y responde `403` a cualquier otro, como el del add-on servido por Kodi. Se configura con variables de entorno **del proceso de Ollama**:

| Variable | Qué hace |
|---|---|
| `OLLAMA_ORIGINS` | Orígenes permitidos, separados por comas, p. ej. `http://192.168.1.10:8080`. |
| `OLLAMA_HOST` | Dirección en la que escucha (por defecto `127.0.0.1:11434`). Si Ollama no corre en la misma máquina que el navegador, p. ej. `0.0.0.0:11434`. |

Si Ollama corre como servicio, las variables se ponen en la configuración del servicio (p. ej. con `systemctl edit ollama.service` en Linux) y se reinicia.

**Comprobarlo** con un preflight, como lo haría el navegador (debe responder `204` con `Access-Control-Allow-Origin` igual al origen que pasas):

```bash
curl -i -X OPTIONS http://127.0.0.1:3000/mcp \
  -H "Origin: http://localhost:4200" \
  -H "Access-Control-Request-Method: POST" \
  -H "Access-Control-Request-Headers: authorization, content-type"
```

Con un origen que no está en la lista, la respuesta no trae ninguna cabecera `Access-Control-*`.

## Contexto del modelo del asistente (Ollama)

El asistente de la app manda al modelo las instrucciones, las tools de los grupos activos y la conversación, y todo tiene que caber en su **contexto**. Si no cabe, Ollama recorta el principio del prompt —justo donde van las instrucciones y las tools— sin dar ningún error: el modelo empieza a contestar en inglés o a decir que «no tiene herramientas». En el log de Ollama aparece `truncating input prompt`.

**Cuánto ocupan las tools** (tokens del prompt base, sin conversación; medido con `qwen3:8b`):

| Grupos activos | Tokens |
|---|---|
| Solo las instrucciones | 220 |
| Por defecto (reproducción, biblioteca y cola) | 2355 |
| + ListenBrainz (lectura) | 3426 |
| + ListenBrainz (lectura y escritura) | 3966 |
| Los 8 grupos | 4799 |

Por grupo: biblioteca 1241, ListenBrainz lectura 1148, cola 622, ListenBrainz escritura 617, mantenimiento 446, reproducción 426, mando 368, favoritos 250. Una conversación con tools suma además entre 1000 y 2500 tokens (resultados de hasta 3000 caracteres, razonamiento y respuesta). **Cada grupo que no necesites es contexto que ahorras.**

**Qué contexto tiene cada proveedor**

- **Ollama** (proveedor nativo): la app pide `num_ctx` 8192 en cada petición (`CONTEXT_LENGTH`).
- **Servidor OpenAI-compatible**: la API de Chat Completions no permite pedirlo. Se usa el que tenga el servidor, y en Ollama es **4096** si no lo cambias. Con tus tools es insuficiente en cuanto activas más de los grupos por defecto.

**Resultados** (`qwen3:8b`, tareas de «qué suena» y «dime 5 canciones de un artista», con tools reales de solo lectura; pocas repeticiones, y un modelo pequeño varía entre pasadas):

| Contexto | 3 grupos | 5 grupos | 8 grupos |
|---|---|---|---|
| 4096 | bien | falla | falla (Ollama trunca el prompt) |
| 8192 | bien | bien | a veces falla |
| 16384 | bien | bien | bien |

**Subirlo cuando usas `/v1`.** Elige una de las dos, siempre del lado de Ollama:

- Variable de entorno del proceso de Ollama: `OLLAMA_CONTEXT_LENGTH=8192` (se pone como las de la sección de CORS y se reinicia).
- Un modelo con el contexto fijado: un `Modelfile` con `FROM qwen3:8b` y `PARAMETER num_ctx 8192`, `ollama create qwen3-8k -f Modelfile`, y eliges `qwen3-8k` en el selector de modelo (verificado: Ollama lo respeta por `/v1`).

**Qué contexto elegir.** El contexto no es gratis: la caché consume memoria. En una GPU de 8 GB, `qwen3:8b` cabe entero en GPU hasta 6144 de contexto; con 8192 pasa un 11 % a CPU, con 16384 un 27 % y con 32768 un 44 %, y la respuesta se vuelve más lenta. Lo que mejor funcionó:

- **8192 para hasta 5 grupos.** Es lo que ya envía la app con el proveedor Ollama.
- **Con `OLLAMA_FLASH_ATTENTION=1` y `OLLAMA_KV_CACHE_TYPE=q8_0`** la caché pesa menos y 8192 cabe **100 % en GPU** (en la prueba, con la misma tarea, 3 aciertos de 3). Con 16384 baja del 27 % al 20 % de CPU.
- **16384 solo si necesitas los 8 grupos** o conversaciones largas, y asumiendo una respuesta bastante más lenta si el modelo no cabe en GPU.

La app pide a Ollama que no razone (`think: false`): contesta mucho antes. En las pruebas de #309 el modelo sin razonamiento se saltaba el paso de buscar el `artistid`; con la receta actual del prompt (#314) lo busca. Un servidor OpenAI-compatible sigue con su comportamiento por defecto. El tope de la respuesta es de 2048 tokens; si el modelo no devuelve nada, el chat lo dice.

El detalle de las pruebas (método, tablas completas, memoria por contexto y límites del estudio) está en [`docs/ollama-contexto-asistente.md`](../docs/ollama-contexto-asistente.md).

## Tools

Un `*` marca los parámetros obligatorios. Las tools sin parámetros no se listan con ninguno.

### Reproducción

| Tool | Parámetros | Qué hace |
|---|---|---|
| `kodi_playback_status` | — | Qué suena (item y progreso), volumen y si está en pausa; o que no hay nada reproduciéndose. |
| `kodi_play_pause` | — | Alterna reproducir y pausar. |
| `kodi_stop` | — | Detiene la reproducción. |
| `kodi_next`, `kodi_previous` | — | Pista o vídeo siguiente / anterior. |
| `kodi_set_volume` | `volume`* (0–100) | Fija el volumen. |
| `kodi_set_mute` | `mute`* | Silencia o reactiva el sonido. |

### Biblioteca (solo lectura)

Todas devuelven `items` y `total`, y paginan con `limit` (1–200, por defecto 50) y `offset`. `sort` acepta un método de orden de Kodi (`track`, `artist`, `album`, `title`, `year`, `rating`, `random`…); cada tool trae un orden por defecto sensato.

| Tool | Parámetros | Qué lista |
|---|---|---|
| `kodi_list_songs` | `search`, `genre`, `artist`, `album`, `artistid`, `albumid`, `genreid`, `sort`, `limit`, `offset` | Canciones. |
| `kodi_list_albums` | `search`, `genre`, `artist`, `artistid`, `genreid`, `sort`, `limit`, `offset` | Álbumes. |
| `kodi_list_artists` | `search`, `genre`, `genreid`, `albumid`, `sort`, `limit`, `offset` | Artistas. |
| `kodi_list_audio_genres` | — | Géneros musicales. |
| `kodi_list_movies` | `search`, `genre`, `sort`, `limit`, `offset` | Películas. |
| `kodi_list_tvshows` | `search`, `genre`, `sort`, `limit`, `offset` | Series. |
| `kodi_list_seasons` | `tvshowid`*, `sort`, `limit`, `offset` | Temporadas de una serie. |
| `kodi_list_episodes` | `tvshowid`, `season`, `search`, `sort`, `limit`, `offset` | Episodios (`season` solo tiene sentido junto a `tvshowid`). |
| `kodi_list_video_genres` | `type`* (`movie` o `tvshow`) | Géneros de vídeo. |

Los identificadores que devuelven (`songid`, `albumid`, `artistid`, `movieid`…) son los que consumen las tools de cola.

**Filtros por id.** Filtrar por id es mucho más rápido que por nombre (ver [Rendimiento](#rendimiento)), pero Kodi no acepta cualquier id en cualquier listado, así que cada tool anuncia solo los suyos:

| Listado | Filtros por id válidos |
|---|---|
| `kodi_list_songs` | `artistid`, `albumid`, `genreid` |
| `kodi_list_albums` | `artistid`, `genreid` |
| `kodi_list_artists` | `genreid`, `albumid` |

Los ids son excluyentes: si se dan dos a la vez, la tool devuelve un error («Indica solo uno de: …») en lugar de elegir uno. Un id no válido para esa tool ni se anuncia ni se aplica. Cuando hay un id, los filtros por texto se ignoran. En películas y series solo valen `search` y `genre`.

### Cola y reproducción de items

| Tool | Parámetros | Qué hace |
|---|---|---|
| `kodi_play` | uno de `songid`, `albumid`, `artistid`, `movieid`, `episodeid`, `playlistid`, `file` | Reproduce un item de inmediato. Exige exactamente uno. |
| `kodi_play_songs` | `songids`*, `clear` | Lanza una lista: vacía la cola de audio (salvo `clear=false`), añade las canciones y empieza a reproducirlas. |
| `kodi_playlist_add` | `songids`, `albumids`, `playlistid` | Añade canciones o álbumes a una playlist. |
| `kodi_playlist_clear` | `playlistid` | Vacía una playlist. |
| `kodi_playlist_remove` | `position`* (desde 0), `playlistid` | Quita un item por su posición. |

`playlistid` es `0` para audio y `1` para vídeo; por defecto, `0`.

### Mando a distancia

`kodi_remote_up`, `kodi_remote_down`, `kodi_remote_left`, `kodi_remote_right`, `kodi_remote_select`, `kodi_remote_back`, `kodi_remote_home`, `kodi_remote_context_menu` y `kodi_remote_info`. Ninguna lleva parámetros. Van por el canal del mando de Kodi (`?mediaplayer`), igual que en el frontend.

### Favoritos

| Tool | Qué hace |
|---|---|
| `kodi_list_favourites` | Lista los favoritos guardados. |
| `kodi_favourite_current` | Marca como favorito lo que suena. Si ya lo era, no hace nada. |
| `kodi_unfavourite_current` | Quita de favoritos lo que suena. Si no lo era, no hace nada. |

Kodi solo ofrece añadir y listar, y su orden de añadir **alterna**: con un item que ya es favorito, lo quita. Las tools lo tienen en cuenta: comprueban el estado antes de escribir y verifican el resultado después, y si Kodi acepta la orden sin aplicarla devuelven un error en lugar de un éxito falso.

### Mantenimiento de la biblioteca

| Tool | Parámetros | Qué hace |
|---|---|---|
| `kodi_scan_audio_library`, `kodi_scan_video_library` | — | Busca items nuevos en las fuentes. Solo añade. |
| `kodi_clean_audio_library`, `kodi_clean_video_library` | `confirm`* (debe ser `true`) | **Destructiva.** Borra de la biblioteca los items cuyo fichero ya no existe. |

Escanear y limpiar siguen en segundo plano: la respuesta dice que se han *iniciado*, no que hayan terminado.

Limpiar exige `confirm: true` porque, con una fuente desmontada (p. ej. un disco USB apagado), Kodi ve todos sus ficheros como inexistentes y vacía la biblioteca, con lo que se pierden reproducciones y valoraciones. Comprueba que las fuentes están montadas antes de confirmar.

### Diagnóstico

`kodi_ping` comprueba que el servidor MCP responde. No consulta a Kodi.

## Tools de ListenBrainz

Un `*` marca los parámetros obligatorios. Todas las de lectura aceptan `user` (por defecto, `LISTENBRAINZ_USER`). Trabajan con identificadores de MusicBrainz (*MBID*) y con el nombre de usuario de ListenBrainz.

### Estadísticas e historial (lectura)

| Tool | Parámetros | Qué hace |
|---|---|---|
| `listenbrainz_top_artists` | `range`*, `count`, `user` | Artistas más escuchados. |
| `listenbrainz_top_releases` | `range`*, `count`, `user` | Álbumes más escuchados. |
| `listenbrainz_top_recordings` | `range`*, `count`, `user` | Canciones (*recordings*) más escuchadas. |
| `listenbrainz_listening_activity` | `range`*, `user` | Escuchas por periodo. |
| `listenbrainz_listens` | `count`, `max_ts`, `user` | Historial de escuchas; para paginar hacia atrás, pasa como `max_ts` el timestamp de la última escucha recibida. |

`range` es `week`, `month`, `year` o `all_time`; `count` en las estadísticas va de 1 a 100. Si ListenBrainz aún no ha calculado una estadística, la tool responde que no hay datos en lugar de dar un error.

### Playlists

| Tool | Parámetros | Necesita token | Qué hace |
|---|---|---|---|
| `listenbrainz_user_playlists` | `count`, `offset`, `user` | no | Playlists de un usuario. |
| `listenbrainz_playlists_created_for` | `count`, `offset`, `user` | no | Playlists generadas para un usuario (recomendaciones). |
| `listenbrainz_get_playlist` | `playlist_mbid`*, `fetch_metadata` | no | Una playlist por su MBID, con sus grabaciones. |
| `listenbrainz_create_playlist` | `title`*, `recording_mbids`, `public` | **sí** | Crea una playlist y devuelve su MBID; puede poblarla con grabaciones. |
| `listenbrainz_playlist_add_items` | `playlist_mbid`*, `recording_mbids`*, `offset` | **sí** | Añade grabaciones, al final o a partir de `offset`. |
| `listenbrainz_playlist_remove_items` | `playlist_mbid`*, `index`*, `count` | **sí** | Quita items por posición. |
| `listenbrainz_delete_playlist` | `playlist_mbid`* | **sí** | **Borra la playlist entera.** |

### Favoritos (*loves*)

| Tool | Parámetros | Necesita token | Qué hace |
|---|---|---|---|
| `listenbrainz_set_feedback` | `recording_mbid`*, `feedback`* (`love`, `hate` o `clear`) | **sí** | Marca una grabación como favorita, la rechaza o quita la marca. |
| `listenbrainz_list_loves` | `score`, `count`, `offset`, `user` | no | Grabaciones con *love* de un usuario (con `score=-1`, las rechazadas). |
| `listenbrainz_feedback_for_recordings` | `recording_mbids`*, `user` | no | Feedback de un usuario para una lista de grabaciones (máximo 75 por consulta; una lista mayor se rechaza). |

### Qué tener en cuenta

- **Sin token solo hay lecturas.** Con `LISTENBRAINZ_TOKEN` el servidor puede **modificar la cuenta real** de ListenBrainz: crear y borrar playlists y marcar favoritos tiene efecto inmediato. Trata el token como una contraseña y no lo subas al repositorio.
- **Las lecturas no envían el token**, así que solo ven lo que ListenBrainz hace público: las playlists privadas no aparecen en `listenbrainz_user_playlists` ni se pueden leer con `listenbrainz_get_playlist`, aunque haya token configurado.
- **Las tools de Kodi y las de ListenBrainz son independientes.** Las de Kodi no devuelven MBIDs, así que para marcar en ListenBrainz una canción que suena en Kodi hay que obtener su *recording MBID* de otra fuente (por ejemplo, de las propias estadísticas).

## Ejemplo: lanzar canciones de un artista

Lo que hace un agente, solo con tools:

1. `kodi_list_artists` con `search: "Soda Stereo"` → devuelve el `artistid`.
2. `kodi_list_songs` con `artistid`, `sort: "random"` y `limit: 5` → devuelve los `songid`.
3. `kodi_play_songs` con esos `songids` → las reproduce.

## Rendimiento

En una biblioteca de unas 14 000 canciones sobre un disco USB, medimos que:

- Listar canciones filtrando **por nombre** de artista, álbum o género, o pidiendo las propiedades `artist`, `album` o `genre`, tardaba unos **20 segundos** (y con el límite de 10 s de la tool acababa en error de tiempo de espera).
- Filtrar por **id** (`artistid`, `albumid`, `genreid`) y pedir solo propiedades ligeras respondía en **centésimas de segundo**.

Por eso las tools de lectura devuelven solo propiedades ligeras (en canciones: título, pista, duración y ruta del fichero) y aceptan filtros por id. Lo recomendable es resolver primero el id con un listado rápido (p. ej. `kodi_list_artists` por nombre) y filtrar después por él.

## Seguridad

Este servidor controla la reproducción de Kodi y puede borrar entradas de su biblioteca. Trátalo como tal:

- **Solo loopback por defecto.** Sin `MCP_HOST`, escucha en `127.0.0.1` y no se alcanza desde otras máquinas. En loopback, el SDK valida además la cabecera `Host` (protección frente a *DNS rebinding*).
- **Token obligatorio.** Cada petición necesita `Authorization: Bearer <MCP_TOKEN>`. Se compara en tiempo constante y el esquema `Bearer` no distingue mayúsculas. Usa un valor largo y aleatorio (al menos 16 caracteres; menos produce un aviso al arrancar).
- **CORS no es autenticación.** Listar un origen solo permite que el navegador entregue la respuesta a esa página; quien llegue al puerto sin navegador (con `curl`, por ejemplo) no se ve afectado por la lista, y el token se exige igual. Por eso no se admite `*`, y por eso conviene listar solo las apps que controlas.
- **El token viaja en claro.** El transporte es HTTP, sin TLS. Si necesitas exponerlo fuera de la máquina (`MCP_HOST=0.0.0.0` o una interfaz concreta), pon delante un proxy inverso con TLS y no lo publiques en Internet.
- **Credenciales por entorno.** `KODI_USER`, `KODI_PASS` y `LISTENBRAINZ_TOKEN` se leen del entorno; no van en el código ni en el repositorio. El token de ListenBrainz da acceso de escritura a tu cuenta: quien conecte al endpoint MCP puede usarlo.
- **Las sesiones viven en memoria y no caducan.** Un cliente que abre sesión y desaparece sin cerrarla deja su entrada hasta que se reinicia el servidor. Con loopback, token y un único agente no es un problema; si lo expones en red, hace falta añadir caducidad o un máximo de sesiones.

## Limitaciones conocidas

- Con audio y vídeo reproduciéndose a la vez, las tools de reproducción actúan sobre el primer reproductor activo.
- No hay tool para seguir el progreso de un escaneo o una limpieza.

## Desarrollo

```bash
npm run build   # compila a dist/
npm test        # compila y ejecuta los tests (node:test)
npm run dev     # compila en modo watch
```

- `src/config.ts` lee y valida el entorno.
- `src/kodi-client.ts` es el cliente JSON-RPC de Kodi: `fetch` con identificador de petición propio, autenticación básica opcional, límite de tiempo y lectura del error que Kodi devuelve dentro del cuerpo con HTTP 200.
- `src/server.ts` monta el servidor MCP, el transporte HTTP y la comprobación del token.
- `src/tools/` tiene un fichero por grupo de tools. La lógica son funciones sobre el cliente; el registro las cablea al servidor.

Los tests no necesitan un Kodi: sustituyen `fetch` por uno falso y, para el servidor, conectan un cliente MCP real a un puerto efímero.
