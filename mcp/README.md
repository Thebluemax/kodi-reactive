# kodi-reactive-mcp

Servidor [MCP](https://modelcontextprotocol.io) que expone el control de Kodi como *tools* para agentes de IA: reproducción, biblioteca, cola, mando a distancia, favoritos y mantenimiento. Habla JSON-RPC con el servidor web de Kodi y sirve MCP por HTTP (Streamable HTTP, con streaming SSE).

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

Cada petición a Kodi tiene un límite de 10 segundos; si Kodi no responde, la tool devuelve un error de tiempo de espera en lugar de quedarse colgada. Ese límite no se configura por entorno.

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
| `kodi_list_albums` | los mismos | Álbumes. |
| `kodi_list_artists` | los mismos | Artistas. |
| `kodi_list_audio_genres` | — | Géneros musicales. |
| `kodi_list_movies` | `search`, `genre`, `sort`, `limit`, `offset` | Películas. |
| `kodi_list_tvshows` | `search`, `genre`, `sort`, `limit`, `offset` | Series. |
| `kodi_list_seasons` | `tvshowid`*, `sort`, `limit`, `offset` | Temporadas de una serie. |
| `kodi_list_episodes` | `tvshowid`, `season`, `search`, `sort`, `limit`, `offset` | Episodios (`season` solo tiene sentido junto a `tvshowid`). |
| `kodi_list_video_genres` | `type`* (`movie` o `tvshow`) | Géneros de vídeo. |

Los identificadores que devuelven (`songid`, `albumid`, `artistid`, `movieid`…) son los que consumen las tools de cola.

**Filtros por id.** Filtrar por id es mucho más rápido que por nombre (ver [Rendimiento](#rendimiento)), pero Kodi no acepta cualquier id en cualquier listado:

| Listado | Filtros por id válidos |
|---|---|
| `kodi_list_songs` | `artistid`, `albumid`, `genreid` |
| `kodi_list_albums` | `artistid`, `genreid` |
| `kodi_list_artists` | `genreid`, `albumid` |

Otra combinación (p. ej. `albumid` en `kodi_list_albums`) hace que Kodi responda `Invalid params`, y la tool lo devuelve como error. Si se dan varios ids a la vez, solo se aplica uno (prioridad `artistid`, `albumid`, `genreid`); los filtros por texto se ignoran cuando hay un id. En películas y series solo valen `search` y `genre`.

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
- **El token viaja en claro.** El transporte es HTTP, sin TLS. Si necesitas exponerlo fuera de la máquina (`MCP_HOST=0.0.0.0` o una interfaz concreta), pon delante un proxy inverso con TLS y no lo publiques en Internet.
- **Credenciales de Kodi por entorno.** `KODI_USER` y `KODI_PASS` se leen del entorno; no van en el código ni en el repositorio.
- **Las sesiones viven en memoria y no caducan.** Un cliente que abre sesión y desaparece sin cerrarla deja su entrada hasta que se reinicia el servidor. Con loopback, token y un único agente no es un problema; si lo expones en red, hace falta añadir caducidad o un máximo de sesiones.

## Limitaciones conocidas

- Los listados comparten los mismos parámetros de filtro aunque algunos no apliquen a todos (ver [Filtros por id](#biblioteca-solo-lectura)); una combinación no válida llega a Kodi y vuelve como error.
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
