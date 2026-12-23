# assistant-native-tools Specification

## Purpose
Permite que el asistente actúe sobre Kodi y ListenBrainz con tools ejecutadas por la propia app, sin depender de un servidor MCP, y que las combine con las de un MCP cuando lo haya.

## Requirements

### Requirement: Tools de Kodi nativas
El sistema SHALL ofrecer sin servidor MCP las tools de Kodi de reproducción, biblioteca, cola y favoritos, con los mismos nombres, descripciones y parámetros que las del servidor MCP, ejecutadas contra el Kodi al que está conectada la app.

#### Scenario: Sin MCP configurado
- **WHEN** el usuario pide pausar la reproducción sin tener configurado ningún servidor MCP
- **THEN** el modelo dispone de la tool, se ejecuta contra Kodi y el usuario ve el resultado

#### Scenario: Búsqueda y reproducción encadenadas
- **WHEN** el usuario pide poner canciones de un género
- **THEN** el modelo puede listarlas y reproducirlas solo con tools nativas

#### Scenario: Grupo sin tools nativas
- **WHEN** el usuario activa el grupo de mando sin tener MCP configurado
- **THEN** no se ofrece ninguna tool de ese grupo y el resto sigue funcionando

### Requirement: Fallos y argumentos de las tools nativas
El sistema SHALL validar los argumentos de una tool nativa antes de llamar a Kodi. Un argumento inválido o un rechazo de Kodi MUST entregarse al modelo como resultado de error, sin cortar la conversación.

#### Scenario: Argumento inválido
- **WHEN** el modelo pide fijar el volumen a 150
- **THEN** no se llama a Kodi y el modelo recibe un error que dice qué argumento está mal

#### Scenario: Kodi rechaza la orden
- **WHEN** Kodi responde con un error
- **THEN** el error se muestra en la conversación y se entrega al modelo

### Requirement: Combinar con el servidor MCP
Con URL y token de MCP configurados, el sistema SHALL ofrecer las tools nativas más las del MCP cuyo nombre no exista entre las nativas. En un nombre repetido MUST ofrecer una sola tool y ejecutarla de forma nativa.

#### Scenario: Nombre repetido
- **WHEN** el MCP ofrece `kodi_play_pause` y el modelo la pide
- **THEN** aparece una sola vez y se ejecuta en la app

#### Scenario: Tool que solo tiene el MCP
- **WHEN** el grupo de mando está activo y el modelo pide una de sus tools
- **THEN** se ejecuta contra el servidor MCP

#### Scenario: MCP caído
- **WHEN** el servidor MCP está configurado pero no responde o rechaza el token
- **THEN** el turno continúa con las tools nativas y el usuario ve un aviso con la causa

### Requirement: Tools de ListenBrainz nativas
El sistema SHALL ofrecer sin servidor MCP las tools de ListenBrainz de lectura y de escritura, con los mismos nombres y parámetros que las del servidor MCP. Las lecturas SHALL usar el usuario de los ajustes si no se indica otro. Las escrituras MUST exigir el token de usuario y, sin él, fallar sin enviar ninguna petición. El token MUST enviarse solo a ListenBrainz y solo en las escrituras.

#### Scenario: Consultar lo escuchado
- **WHEN** el usuario pregunta qué ha escuchado sin tener configurado ningún servidor MCP
- **THEN** el modelo dispone de la tool, se consulta ListenBrainz con su usuario y ve el resultado

#### Scenario: Estadística sin calcular
- **WHEN** ListenBrainz responde sin contenido a una estadística
- **THEN** el modelo recibe que aún no hay datos para ese rango

#### Scenario: Escribir sin token
- **WHEN** el modelo pide marcar un favorito sin token configurado
- **THEN** no se envía nada y el error dice que hay que ponerlo en los ajustes

#### Scenario: Token rechazado
- **WHEN** ListenBrainz responde 401 a una escritura
- **THEN** el error dice que se revise el token

### Requirement: Periodos de las estadísticas
Las tools de estadísticas SHALL admitir el periodo en curso (`this_week`, `this_month`, `this_year`), el anterior (`week`, `month`, `year`) y `all_time`. El sistema SHALL decir al modelo la fecha actual.

#### Scenario: El año pasado
- **WHEN** en 2026 el usuario pide su top de 2025
- **THEN** el modelo consulta el periodo `year`, sin tratar 2025 como futuro

#### Scenario: Año sin estadísticas
- **WHEN** el modelo pide las estadísticas de un año que no es el actual ni el anterior
- **THEN** no se llama a ListenBrainz y el error dice qué años hay

### Requirement: Respuestas compactas de ListenBrainz
El sistema SHALL devolver de ListenBrainz solo los campos que el modelo usa, conservando los MBID que piden otras tools y los datos de paginación.

#### Scenario: Historial
- **WHEN** se consultan 25 escuchas
- **THEN** cada una trae canción, artista, `recording_mbid` y `listened_at`, y al menos 20 caben en el resultado que recibe el modelo

### Requirement: Datos de lo que suena
El estado de reproducción SHALL incluir el género de la pista y, si Kodi lo tiene, su MBID como `recording_mbid`.

#### Scenario: Me gusta en ListenBrainz
- **WHEN** el usuario pide marcar en ListenBrainz la canción que suena y está etiquetada con MBID
- **THEN** el modelo obtiene el `recording_mbid` del estado de reproducción

### Requirement: Filtros que no se pueden combinar
Si un listado recibe un id y un filtro de texto, el sistema MUST devolver un error que diga cómo hacerlo, en lugar de ignorar el texto.

#### Scenario: Título dentro de un género
- **WHEN** el modelo pide canciones con `genreid` y `search`
- **THEN** no se llama a Kodi y el error indica usar el nombre del género

### Requirement: Listados compactos
El sistema SHALL devolver de cada canción solo su identificador y su título, y cada género como `id:nombre`, para que quepan en el contexto del modelo.

#### Scenario: Canciones
- **WHEN** se listan canciones
- **THEN** cada una trae `songid` y `title`, sin ruta de archivo

#### Scenario: Géneros
- **WHEN** se listan géneros de audio o de vídeo
- **THEN** cada uno llega como `id:nombre`
