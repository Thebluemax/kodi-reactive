# Tasks

## 1. Dominio

- [x] 1.1 Añadir `FavouritesGetFavourites` y `FavouritesAddFavourite` a `shared/enums/methods.ts`; verificar que compila
- [x] 1.2 Crear entidad y repositorio abstracto en `domains/favourites/domain`, repositorio Kodi en `infrastructure` (listar, alternar, reproducir) y `FAVOURITES_PROVIDERS` en `app.config.ts`; verificar con spec del repositorio, incluido `favourites: null`
- [x] 1.3 Crear caso de uso de marcar/desmarcar con estado deseado; verificar con specs: ya en ese estado no envía, verificación fallida da error
- [x] 1.4 Crear `FavouritesFacade` con caché, `isFavourite` y rutas pendientes; verificar con specs: una sola carga, sin doble envío

## 2. Botón

- [x] 2.1 Crear `favourite-toggle` y registrar iconos `heart` / `heart-outline` en `src/icons.ts`; verificar con spec: marcado, desmarcado, sin ruta
- [x] 2.2 Colocarlo en `movie-detail`, filas de episodio de `tvshow-detail` y filas de pista de `album-detail`; verificar que los specs existentes siguen pasando
- [x] 2.3 Colocar `favourite-toggle` en la barra de reproducción, solo para canciones; verificar con tests y build

## 3. Sección

- [x] 3.1 Crear componente de la sección (lista, reproducir, quitar, vacío, error); verificar con spec
- [x] 3.2 Añadir ruta `favourites` y entrada de menú; verificar la navegación en `npm start`

## 4. Cierre

- [x] 4.1 Ejecutar tests y build; verificar que terminan sin errores
- [x] 4.2 QA del operador contra Kodi real: marcar, desmarcar y reproducir película, episodio y canción
