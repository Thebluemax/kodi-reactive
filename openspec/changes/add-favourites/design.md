# Design

## Context

Kodi solo expone `Favourites.GetFavourites` y `Favourites.AddFavourite`; la segunda quita el favorito si ya existe. Un favorito no lleva id de biblioteca, solo ruta. `mcp/src/tools/favourites.ts` ya resuelve el interruptor con «comprobar, alternar, verificar».

## Goals / Non-Goals

**Goals:** dominio DDD `favourites` con la misma estructura que `domains/files`; una sola caché de la lista compartida por todas las vistas.

**Non-Goals:** compartir código con el MCP (otro cliente, Promises frente a Observables); refrescar la caché por notificaciones del socket; botón en `track-item` u otras listas.

## Decisions

- **Intención explícita, no «alternar».** El caso de uso recibe el estado deseado: relee la lista, no hace nada si ya coincide, envía `AddFavourite` y relee para verificar. Alternar según la caché podría hacer lo contrario de lo pedido si cambió desde otro cliente.
- **Al quitar se reenvían los datos guardados** (`title`, `type`, `path`, `thumbnail`), no los de la biblioteca, como hace el MCP.
- **`FavouritesFacade` (`providedIn: 'root'`) con signals:** lista, estado de carga, error y rutas pendientes. `isFavourite(path)` sale de un `computed` con un `Set`. Se carga al primer uso y se recarga al entrar en la sección. Alternativa descartada: consultar por componente (una petición por fila).
- **Botón compartido `favourite-toggle`** en `domains/favourites/presentation`, con entradas `title`, `path`, `thumbnail`; los tres detalles solo lo colocan. Evita repetir lógica tres veces.
- **Operaciones en serie** (`concatMap`) para que dos comprobaciones no se crucen.
- **Reproducción** con `Player.Open { item: { file } }` desde el repositorio de favoritos.
- **Ruta `favourites`** en `LAYOUT_ROUTES` con carga diferida y entrada en el menú del shell.
- Respuesta sin favoritos: Kodi devuelve `favourites: null`; se mapea a lista vacía.

## Risks / Trade-offs

- [Otro cliente cambia favoritos y el icono queda desfasado] → se relee antes de cada operación y al entrar en la sección.
- [Carrera con otro cliente entre comprobar y enviar] → la verificación posterior detecta y notifica; no hay operación atómica en la API.
- [Rutas que Kodi normalice distinto de `file`] → la verificación lo delata; QA con película, episodio y canción reales.
