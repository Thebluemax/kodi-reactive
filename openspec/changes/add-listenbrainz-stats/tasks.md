# Tasks

## 1. Persistencia del nombre de usuario

- [x] 1.1 Crear `ListenBrainzConfigService` con clave nueva en `localStorage` y el username expuesto como signal (`setUsername`, `clearUsername`), siguiendo el patrón de `KodiConfigService`; verificar con spec zoneless (stub de `localStorage`, sin `zone.js/testing`) que persiste, cambia y borra el valor
- [x] 1.2 Añadir en la página de **Ajustes** un campo para editar y borrar el username de ListenBrainz; verificar que al guardar se refleja en el signal del servicio

## 2. Capa de dominio (`domains/listenbrainz/domain/`)

- [x] 2.1 Definir entidades `Listen`, `StatEntry` (top de artistas/álbumes/grabaciones) y `ListeningActivity`, con sus factorías de mapeo; verificar con specs de factoría que un payload de ejemplo mapea los campos esperados
- [x] 2.2 Definir la interfaz de repositorio `ListenBrainzRepository` con solo métodos de lectura (`getListens`, `getTopArtists`, `getTopReleases`, `getTopRecordings`, `getListeningActivity`); verificar que la interfaz no declara ninguna operación de escritura

## 3. Capa de infraestructura (`domains/listenbrainz/infrastructure/`)

- [x] 3.1 Implementar `ListenBrainzHttpRepository` con `HttpClient` contra `https://api.listenbrainz.org` (base `/1`), solo métodos GET; confirmar endpoints, tokens de `range` y nombres de campos contra la documentación oficial. Verificar con spec que usa `HttpTestingController`, que las URLs y parámetros son los esperados y que no se emite ninguna petición que no sea GET
- [x] 3.2 Implementar la paginación del historial por `max_ts` (siguiente página = ts de la escucha más antigua ya recibida); verificar con spec que la segunda llamada envía el `max_ts` correcto
- [x] 3.3 Mapear respuestas especiales a resultados de dominio: `204 No Content` de estadísticas → "sin datos todavía", 404/usuario sin datos → "inexistente o privado", error de red/429 → error reintetable; verificar con specs de `HttpTestingController` cada caso

## 4. Capa de aplicación (`domains/listenbrainz/application/`)

- [x] 4.1 Crear un facade con estado basado en signals para el historial (lista acumulada, cargar más) y para las estadísticas (tops + actividad) con el rango seleccionado; verificar con spec zoneless que cambiar el username recarga y que "cargar más" no duplica escuchas
- [x] 4.2 Modelar el estado discriminado de vista (sin-username / inexistente-o-privado / sin-datos / error / ok) y el cambio de rango que recarga estadísticas; verificar con spec que cada respuesta del repositorio produce el estado correcto

## 5. Capa de presentación (`domains/listenbrainz/presentation/`)

- [x] 5.1 Crear el componente contenedor de la sección ListenBrainz (standalone, OnPush, signals) con entrada inline del username cuando está vacío; verificar en navegador que sin username pide uno y que al guardarlo carga datos
- [x] 5.2 Crear la vista de historial (lista de escuchas con artista, título y fecha, y acción "cargar más"); verificar en navegador el orden descendente y la carga incremental
- [x] 5.3 Crear la vista de estadísticas (top de artistas, álbumes y grabaciones + actividad) con selector de rango semana/mes/año/todo; verificar en navegador que cambiar el rango recarga
- [x] 5.4 Implementar los estados vacío y de error (sin datos, inexistente/privado, fallo con reintento que conserva el username); verificar en navegador cada estado

## 6. Navegación e integración

- [x] 6.1 Registrar la ruta `listenbrainz` (lazy) y añadir la entrada de menú "ListenBrainz" en el shell (`layout/`); verificar que la entrada navega a la sección
- [x] 6.2 Exponer el API público del dominio por su `index.ts`; verificar que la app compila importando solo desde el barrel del dominio

## 8. CORS (llamada directa a la API pública)

- [x] 8.1 Comprobado en vivo que `api.listenbrainz.org` envía cabeceras CORS (`Access-Control-Allow-Origin: *`, métodos `OPTIONS, GET, HEAD`) en GET y en el preflight, también en los endpoints de estadísticas
- [x] 8.2 Resolver la base de la API directamente desde `environment.listenBrainzApiUrl` = `https://api.listenbrainz.org/1` en todos los entornos; sin proxy, sin URL de proxy configurable ni campo en Ajustes; retirada la ruta `/listenbrainz` de `ops/proxy.js`; verificar con spec que el repositorio llama directo a la base del entorno

## 9. Visualización de estadísticas (gráficos)

- [x] 9.1 Registrar en el registro global de iconos (`src/icons.ts`) `statsChartOutline` (botón de la barra, antes invisible), `barChartOutline` y `personOutline` (estados vacíos de la sección); verificar que el botón de la barra muestra icono
- [x] 9.2 Mostrar los tops (artistas, álbumes, grabaciones) como gráficos de barras horizontales con Chart.js (componente reutilizable `BarChartComponent`, canvas, dibujado imperativo en un effect acorde con zoneless, registrando solo los módulos de barras); álbumes y grabaciones incluyen el artista en la etiqueta
- [x] 9.3 Mostrar la actividad de escucha como gráfico de barras verticales con Chart.js
- [x] 9.6 Añadir la dependencia `chart.js` y tomar los colores de las variables de tema de Ionic (claro/oscuro); tooltips con el número de escuchas
- [x] 9.4 Etiquetar cada barra con `role="img"` y `aria-label` (nombre + escuchas) para accesibilidad
- [x] 9.5 Revisión manual en navegador: comprobar que el icono de la barra aparece y que los gráficos (tops y actividad) se ven y escalan bien en tema claro y oscuro

## 7. Verificación global

- [ ] 7.1 Pasar `npm run build`, `npm test` (suite completa, zoneless) y el empaquetado del add-on (`make package`); verificar que todo queda en verde y que el zip no incluye nada nuevo de escritura hacia ListenBrainz
- [x] 7.2 Revisión manual de solo-lectura: inspeccionar las peticiones de red de la sección y confirmar que todas son GET a `api.listenbrainz.org`, sin token ni cuerpo de envío
