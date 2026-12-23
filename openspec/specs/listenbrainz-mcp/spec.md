# listenbrainz-mcp Specification

## Purpose
Exponer ListenBrainz a agentes de IA como herramientas (tools) MCP: leer las estadísticas de escucha de un usuario, consultar y crear sus playlists, y gestionar sus favoritos ("loves"). La raíz de la API, el usuario por defecto y el token de usuario SHALL estar externalizados, y las escrituras SHALL exigir ese token.

## Requirements

### Requirement: Exponer ListenBrainz como tools MCP

El sistema SHALL ofrecer, en el servidor MCP ya existente, un conjunto de tools con las que un agente consulta y modifica datos de ListenBrainz. Cada tool SHALL declarar su esquema de entrada y SHALL devolver un resultado estructurado o un error legible. El servidor SHALL traducir cada invocación a una o más peticiones HTTP a la API de ListenBrainz.

#### Scenario: El agente descubre las tools de ListenBrainz

- **WHEN** un cliente MCP conectado lista las tools
- **THEN** el servidor incluye, junto a las de Kodi, las tools de estadísticas, playlists y favoritos de ListenBrainz, cada una con nombre, descripción y esquema de entrada

#### Scenario: Una invocación se traduce a la API de ListenBrainz

- **WHEN** el agente invoca una tool de ListenBrainz con argumentos válidos
- **THEN** el servidor emite la petición HTTP correspondiente a la API de ListenBrainz y devuelve el resultado al agente

### Requirement: Configuración y token externalizados

El sistema SHALL tomar de variables de entorno la raíz de la API de ListenBrainz, el nombre de usuario por defecto para las consultas, el token de usuario para las escrituras y la cadena de `User-Agent`. El sistema NO SHALL contener el token ni direcciones embebidas en el código. El sistema SHALL enviar un `User-Agent` identificable en toda petición y SHALL respetar el límite de una petición por segundo de la API.

#### Scenario: Usuario por defecto y sobrescritura

- **WHEN** una tool de consulta se invoca sin nombre de usuario
- **THEN** el servidor usa el usuario configurado por entorno; y si la invocación trae un usuario explícito, usa ese

#### Scenario: User-Agent y límite de peticiones

- **WHEN** el servidor emite peticiones a ListenBrainz
- **THEN** cada petición incluye el `User-Agent` configurado y el servidor no supera una petición por segundo, respetando la cabecera de límite que devuelve la API

### Requirement: Escrituras protegidas por token, lecturas sin él

Dado que marcar favoritos y crear o borrar playlists modifican la cuenta del usuario, el sistema SHALL incluir la cabecera `Authorization: Token` con el token de entorno solo en las tools de escritura. Si el token no está configurado, el sistema SHALL seguir ofreciendo las tools de solo lectura y SHALL rechazar cada tool de escritura con un error que nombra la variable del token.

#### Scenario: Escritura sin token configurado

- **WHEN** el agente invoca una tool de escritura (crear/añadir/quitar/borrar en playlists, o marcar un favorito) y no hay token configurado
- **THEN** el servidor rechaza la invocación con un error que nombra la variable del token y no emite ninguna petición de escritura

#### Scenario: Lecturas disponibles sin token

- **WHEN** no hay token configurado y el agente invoca una tool de lectura (estadísticas, consultar playlists o listar favoritos)
- **THEN** el servidor responde con los datos sin exigir token

### Requirement: Tools de estadísticas de escucha

El sistema SHALL ofrecer tools para leer las estadísticas de un usuario de ListenBrainz: top de artistas, de álbumes (releases) y de grabaciones (recordings) por rango temporal, su actividad de escucha y su historial de escuchas. Los resultados SHALL devolverse de forma estructurada, con los identificadores (incluido el recording MBID cuando la API lo da) que consumen otras tools.

#### Scenario: Top de artistas por rango

- **WHEN** el agente invoca la tool de top de artistas con un usuario y un rango
- **THEN** el servidor devuelve los artistas más escuchados de ese rango de forma estructurada

#### Scenario: Rango aún no calculado

- **WHEN** el agente pide una estadística que ListenBrainz todavía no ha calculado para ese rango (la API responde 204 No Content)
- **THEN** el servidor lo reporta como "sin datos aún", distinto de un resultado calculado y vacío

#### Scenario: Historial de escuchas paginado

- **WHEN** el agente invoca la tool de historial de escuchas, opcionalmente con un límite temporal para paginar hacia atrás
- **THEN** el servidor devuelve esa página de escuchas con la marca temporal que permite pedir la siguiente

### Requirement: Tools de consulta de playlists

El sistema SHALL ofrecer tools para consultar playlists de ListenBrainz: listar las playlists de un usuario, listar las creadas para él y obtener una playlist por su MBID. Los resultados SHALL incluir el MBID de cada playlist para usarlo en otras tools.

#### Scenario: Listar las playlists de un usuario

- **WHEN** el agente invoca la tool de playlists de un usuario
- **THEN** el servidor devuelve sus playlists con su MBID, título y metadatos

#### Scenario: Obtener una playlist por su MBID

- **WHEN** el agente invoca la tool de obtener playlist con un MBID
- **THEN** el servidor devuelve esa playlist y sus grabaciones

### Requirement: Tools de creación y gestión de playlists

El sistema SHALL ofrecer tools, que exigen token, para crear una playlist (con título y, opcionalmente, grabaciones por MBID), añadir grabaciones a una playlist, quitar items de una playlist y borrar una playlist. La creación SHALL devolver el MBID de la playlist nueva.

#### Scenario: Crear una playlist

- **WHEN** el agente invoca la tool de crear playlist con un título y, opcionalmente, grabaciones
- **THEN** el servidor crea la playlist en ListenBrainz y devuelve su MBID

#### Scenario: Añadir una grabación a una playlist

- **WHEN** el agente invoca la tool de añadir item con un MBID de playlist y uno o más recording MBID
- **THEN** el servidor añade esas grabaciones a la playlist y confirma el resultado

#### Scenario: Borrar una playlist

- **WHEN** el agente invoca la tool de borrar playlist con un MBID
- **THEN** el servidor ordena a ListenBrainz borrar esa playlist y confirma el resultado

### Requirement: Tools de favoritos ("loves")

El sistema SHALL ofrecer una tool, que exige token, para marcar una grabación como favorita (love), como rechazada (hate) o para quitar la marca, identificando la grabación por su recording MBID. El sistema SHALL ofrecer además tools de lectura para listar las grabaciones con love de un usuario y para consultar el feedback de una lista de grabaciones.

#### Scenario: Marcar una grabación como favorita

- **WHEN** el agente invoca la tool de feedback con un recording MBID y el valor de love
- **THEN** el servidor registra el love en ListenBrainz y confirma el resultado

#### Scenario: Quitar la marca de una grabación

- **WHEN** el agente invoca la tool de feedback con el valor de "quitar"
- **THEN** el servidor elimina el feedback previo de esa grabación y confirma el resultado

#### Scenario: Listar las grabaciones con love de un usuario

- **WHEN** el agente invoca la tool de listar favoritos de un usuario
- **THEN** el servidor devuelve las grabaciones con love, paginadas

#### Scenario: Consultar el feedback de varias grabaciones

- **WHEN** el agente invoca la tool de feedback para una lista de recording MBID
- **THEN** el servidor devuelve el score de cada grabación, limitando el tamaño del lote para no sobrecargar la API

### Requirement: Errores de ListenBrainz legibles

El sistema SHALL detectar las respuestas de error de la API de ListenBrainz (autenticación inválida, petición mal formada, recurso no encontrado o límite de peticiones excedido) y SHALL devolverlas al agente como un error de la tool con el estado y el mensaje de la API, en lugar de darlas por correctas.

#### Scenario: Token inválido en una escritura

- **WHEN** una tool de escritura se invoca con un token que ListenBrainz rechaza
- **THEN** el servidor devuelve un error de la tool que indica el fallo de autenticación, sin tratar la operación como exitosa

#### Scenario: Límite de peticiones excedido

- **WHEN** la API responde que se ha superado el límite de peticiones
- **THEN** el servidor devuelve un error de la tool que lo indica, en vez de un resultado vacío

### Requirement: Periodos en curso
Las tools de estadísticas SHALL admitir `this_week`, `this_month` y `this_year` además de los periodos anteriores y `all_time`.

#### Scenario: Este año
- **WHEN** se pide el top del año en curso
- **THEN** se consulta el rango `this_year`

#### Scenario: Año sin estadísticas
- **WHEN** se piden las estadísticas de un año que no es el actual ni el anterior
- **THEN** la tool devuelve un error que dice qué años hay, sin llamar a la API

### Requirement: Respuestas compactas
El servidor SHALL devolver de ListenBrainz solo los campos que el modelo usa, conservando los MBID que piden otras tools y los datos de paginación.

#### Scenario: Historial
- **WHEN** se consultan escuchas
- **THEN** cada una trae canción, artista, `recording_mbid` y `listened_at`

#### Scenario: Playlists
- **WHEN** se listan playlists
- **THEN** cada una trae título, MBID y fecha, junto al total y el desplazamiento
