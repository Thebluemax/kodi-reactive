# Proposal

## Why

Kodi permite marcar favoritos, pero Kodi Reactive no deja verlos ni gestionarlos desde la interfaz (issue #217). El issue daba por hecho que no se podían quitar; `Favourites.AddFavourite` funciona como interruptor (comprobado contra un Kodi real y ya usado por el MCP), así que el ciclo completo es posible.

## What Changes

- Botón para marcar y desmarcar favorito en el detalle de película, en cada episodio del detalle de serie y en cada pista del detalle de álbum.
- Botón en la barra de reproducción para marcar y desmarcar la canción que está sonando.
- Sección «Favoritos», accesible desde el menú, que lista los favoritos de tipo `media` y permite reproducirlos y quitarlos.
- Quedan fuera: series, álbumes y artistas (no son un archivo), y los favoritos de tipo `window`, `script`, `androidapp` y `unknown`.

## Capabilities

### New Capabilities
- `favourites`: consultar, marcar, desmarcar y reproducir favoritos de Kodi desde la interfaz.

### Modified Capabilities

Ninguna.

## Impact

- Dominio nuevo `src/app/domains/favourites/`.
- `shared/enums/methods.ts`, `app.config.ts`, `layout/` (ruta y entrada de menú), `src/icons.ts`.
- `movie-detail`, `tvshow-detail`, `album-detail`.
- API: `Favourites.GetFavourites`, `Favourites.AddFavourite`, `Player.Open`. Sin dependencias nuevas.
