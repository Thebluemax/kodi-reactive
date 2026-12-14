# Design

## Context

Ver `proposal.md` → Why. Hasta ahora toda la comunicación del proyecto sale por un único canal hacia Kodi: `KodiRpcService` (JSON-RPC sobre HTTP) y `KodiSocketService` (WebSocket). La configuración de ejecución (puerto WS) se guarda en `localStorage` y se expone con signals desde `KodiConfigService` (`src/app/shared/services/kodi-config.service.ts`). Cada dominio sigue las cuatro capas DDD (`domain/`, `application/`, `infrastructure/`, `presentation/`), con componentes standalone, OnPush y signals.

ListenBrainz es un servicio externo nuevo, ajeno a Kodi, con su propia API pública REST sobre HTTPS. Es la primera dependencia de red del proyecto que no es Kodi.

## Goals / Non-Goals

**Goals:**

- Encajar ListenBrainz como un dominio DDD más (`listenbrainz/`), sin mezclarlo con la infraestructura de Kodi.
- Acceso de solo lectura, verificable: la capa de infraestructura solo expone métodos de consulta.
- Reutilizar el patrón de persistencia de `KodiConfigService` para el username.

**Non-Goals:**

- No se implementa envío de escuchas (`submit-listens`) ni ninguna escritura, ahora ni como opción oculta.
- No se añade autenticación con token de ListenBrainz.
- No se correlacionan las escuchas de ListenBrainz con la biblioteca local de Kodi (posible futuro, fuera de alcance).
- No se cachea en disco; el estado vive en memoria mientras la sección está montada.

## Decisions

### D1. Dominio propio `listenbrainz/`, separado de Kodi

Nuevo `src/app/domains/listenbrainz/` con las cuatro capas. **No** se reutiliza `KodiRpcService`: ese cliente habla JSON-RPC contra Kodi, mientras ListenBrainz es REST contra un dominio público distinto. Mezclarlos acoplaría la sección a que Kodi esté conectado, lo que el spec prohíbe explícitamente.

*Alternativa descartada*: colgar ListenBrainz del dominio `music`. Se descarta porque su origen de datos, su ciclo de vida y su disponibilidad son independientes de la biblioteca de Kodi.

### D2. Cliente HTTP con `HttpClient`, solo lectura

La capa `infrastructure/` usa `HttpClient` de Angular directamente contra `https://api.listenbrainz.org`. El repositorio solo ofrece métodos `get*` (sin `post`/`put`/`delete`), de modo que "solo lectura" es una propiedad estructural del código, no una convención. La URL base es una constante del dominio.

Endpoints públicos previstos (base `/1`):

- Historial: `GET /1/user/{user}/listens` (paginación hacia atrás con `max_ts`, tamaño con `count`).
- Top artistas: `GET /1/stats/user/{user}/artists?range={range}`.
- Top álbumes: `GET /1/stats/user/{user}/releases?range={range}`.
- Top grabaciones: `GET /1/stats/user/{user}/recordings?range={range}`.
- Actividad de escucha: `GET /1/stats/user/{user}/listening-activity?range={range}`.

Los tokens exactos de `range` (`week`/`month`/`year`/`all_time`) y los nombres de campos de la respuesta se confirman contra la documentación oficial al implementar (ver Risks). La capa `domain/` define entidades propias (`Listen`, `StatEntry`, `ListeningActivity`) y el repositorio mapea la respuesta cruda a ellas, para que la forma de la API no se filtre a presentación.

### D3. Paginación del historial por `max_ts`

El feed carga una página inicial y, al pedir más, repite la llamada con `max_ts` = marca de tiempo de la escucha más antigua ya mostrada. Así se evita duplicar y se respeta el modelo de la API, que no es por número de página. El estado acumulado vive en un signal de la capa `application/`.

### D4. Username en `localStorage` vía servicio con signals

Un `ListenBrainzConfigService` (en el dominio o en `shared/`, a decidir al implementar) análogo a `KodiConfigService`: clave nueva en `localStorage`, valor expuesto como signal, con `setUsername`/`clearUsername`. La página de **Ajustes** gana un campo para editarlo; la sección ofrece además entrada inline cuando está vacío. El resto del dominio reacciona al signal del username (recarga al cambiar).

### D6. CORS: base de API configurable con proxy opcional

ListenBrainz **no envía cabeceras CORS** (comprobado en vivo: ni en GET ni en el preflight). El navegador bloquea la llamada desde cualquier origen web. Kodi no sufre esto porque el add-on lo sirve su propio webserver —mismo origen que el JSON-RPC—, pero ListenBrainz es otro origen y en producción el add-on es estático: no hay servidor que añada CORS.

Decisión: la base de la API se resuelve en `ListenBrainzConfigService.baseUrl()`:

- Si hay una **URL de proxy** configurada (nuevo ajuste, persistido en `localStorage`), se usa esa (`<proxy>/1`).
- Si no, el valor de `environment.listenBrainzApiUrl`: en desarrollo apunta al proxy local `ops/proxy.js` (prefijo `/listenbrainz`, que añade CORS); en producción, directo a `https://api.listenbrainz.org/1`.

Así la sección funciona en desarrollo sin configurar nada, y en producción quien quiera la activa apuntando el ajuste a un reenvío propio. Se mantiene la privacidad: el proxy lo controla el usuario, no un tercero.

*Alternativas descartadas*: un add-on de servicio (Python) que haga de proxy —demasiado alcance, otro add-on y su empaquetado— y un proxy CORS público —dependencia de un tercero que ve el username—.

### D5. Mapeo de estados y errores

La capa `application/` distingue cuatro situaciones que el spec exige separar: sin username, usuario inexistente/privado (p. ej. 404 o respuesta sin datos de usuario), usuario sin datos todavía (los endpoints de estadísticas pueden responder `204 No Content` mientras ListenBrainz aún no ha calculado), y fallo de red/API. Se modelan como un estado discriminado por vista, no como un simple booleano de error.

## Risks / Trade-offs

- **CORS** → ListenBrainz no envía cabeceras CORS, así que no se puede llamar directa desde el navegador. Resuelto en D6: base de API configurable, proxy local en desarrollo y URL de proxy opcional para producción. Sin proxy en producción, la sección no carga datos y lo comunica con su estado de error.
- **Detalles exactos de la API (campos y tokens de `range`)** → Se confirman contra la documentación oficial al implementar; el mapeo queda aislado en `infrastructure/`, así que un ajuste no toca `domain`, `application` ni `presentation`.
- **Límite de peticiones (rate limit)** → ListenBrainz aplica rate limiting; cambiar de rango o paginar rápido podría toparse. Mitigación: no refrescar en bucle, cargar bajo demanda, y tratar el 429 dentro del estado de error con reintento.
- **Datos privados** → Si el usuario tiene el perfil en privado, la API no devuelve datos; se trata como "inexistente o privado" (D5), sin exponerlo como fallo.
- **Trade-off de no cachear** → Volver a entrar en la sección recarga. Aceptable para v1; simplifica y evita datos obsoletos.
