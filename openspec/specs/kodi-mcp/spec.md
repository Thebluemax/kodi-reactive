# kodi-mcp Specification

## Purpose
Exponer el control de Kodi (reproducción, lectura de biblioteca, cola, mando a distancia y mantenimiento) como herramientas (tools) invocables por agentes de IA a través del Model Context Protocol, con la conexión y las credenciales externalizadas y el endpoint protegido.

## Requirements

### Requirement: Exponer el control de Kodi como servidor MCP

El sistema SHALL ofrecer un servidor MCP que publique un conjunto de tools con las que un agente puede controlar una instancia de Kodi. Cada tool SHALL declarar su esquema de entrada y SHALL devolver un resultado estructurado o un error legible. El servidor SHALL traducir cada invocación a una o más peticiones JSON-RPC a Kodi.

#### Scenario: El agente descubre las tools disponibles

- **WHEN** un cliente MCP se conecta al servidor y lista las tools
- **THEN** el servidor devuelve las tools de reproducción, biblioteca, cola, mando y mantenimiento, cada una con nombre, descripción y esquema de entrada

#### Scenario: Una invocación se traduce a JSON-RPC

- **WHEN** el agente invoca una tool con argumentos válidos
- **THEN** el servidor emite la petición JSON-RPC correspondiente a Kodi y devuelve el resultado al agente

### Requirement: Transporte HTTP/SSE

El sistema SHALL servir el protocolo MCP sobre HTTP con Server-Sent Events, de modo que un agente remoto pueda conectarse por red a un endpoint del servidor.

#### Scenario: Un agente se conecta por el endpoint

- **WHEN** un cliente MCP abre una conexión SSE contra el endpoint del servidor con un token válido
- **THEN** se establece la sesión MCP y el agente puede listar e invocar tools

### Requirement: Configuración y credenciales externalizadas

El sistema SHALL tomar de variables de entorno la dirección y el puerto de Kodi, las credenciales de su auth básica, la dirección y el puerto de escucha del servidor MCP y el token del endpoint. El sistema NO SHALL contener credenciales ni direcciones embebidas en el código.

#### Scenario: Arranque sin configuración obligatoria

- **WHEN** el servidor arranca sin las variables de entorno obligatorias
- **THEN** falla al arrancar con un mensaje que nombra las variables que faltan, en lugar de usar valores embebidos

#### Scenario: Autenticación básica contra Kodi

- **WHEN** Kodi exige auth básica y las credenciales están en el entorno
- **THEN** el servidor las incluye en cada petición JSON-RPC

### Requirement: Endpoint protegido y bind restringido

Dado que el servidor controla la reproducción y la biblioteca de Kodi, el sistema SHALL escuchar por defecto solo en la interfaz de loopback (`127.0.0.1`) y SHALL exigir un token en cada conexión al endpoint MCP. El sistema SHALL rechazar las conexiones sin token válido.

#### Scenario: Conexión sin token válido

- **WHEN** un cliente intenta conectarse al endpoint MCP sin token o con un token incorrecto
- **THEN** el servidor rechaza la conexión y no expone ninguna tool

#### Scenario: Bind por defecto a loopback

- **WHEN** el servidor arranca sin configurar explícitamente una dirección de escucha
- **THEN** escucha solo en `127.0.0.1` y no es alcanzable desde otras máquinas

### Requirement: Tools de reproducción

El sistema SHALL ofrecer tools para consultar el estado de reproducción actual y para controlar el transporte: play/pausa, stop, anterior, siguiente y volumen (incluido silenciar). Las lecturas SHALL devolver el estado actual; las órdenes SHALL confirmar éxito o devolver el error de Kodi.

#### Scenario: Consultar lo que suena

- **WHEN** el agente invoca la tool de estado de reproducción
- **THEN** el servidor devuelve el item actual y las propiedades del reproductor activo (o indica que no hay nada reproduciéndose)

#### Scenario: Pausar la reproducción

- **WHEN** el agente invoca la tool de play/pausa mientras algo suena
- **THEN** el servidor ordena la pausa a Kodi y confirma el resultado

#### Scenario: Cambiar el volumen

- **WHEN** el agente invoca la tool de volumen con un valor válido
- **THEN** el servidor fija ese volumen en Kodi y confirma el resultado

### Requirement: Tools de lectura de biblioteca

El sistema SHALL ofrecer tools para listar y buscar en la biblioteca de Kodi: álbumes, artistas, canciones y géneros de audio, y películas, series, temporadas y episodios de vídeo. Cada tool SHALL aceptar criterios de filtrado y paginación cuando Kodi los soporte y SHALL devolver los resultados de forma estructurada.

#### Scenario: Buscar álbumes

- **WHEN** el agente invoca la tool de álbumes con un criterio de búsqueda
- **THEN** el servidor devuelve los álbumes que coinciden, con sus identificadores para usarlos en otras tools

#### Scenario: Listar películas

- **WHEN** el agente invoca la tool de películas con una página
- **THEN** el servidor devuelve esa página de películas y el total disponible

### Requirement: Tools de cola y reproducción de items

El sistema SHALL ofrecer tools para reproducir un item de biblioteca directamente y para gestionar la playlist de Kodi: añadir items, vaciarla y quitar items. Las tools SHALL identificar los items por los identificadores devueltos por las tools de lectura de biblioteca.

#### Scenario: Reproducir un álbum

- **WHEN** el agente invoca la tool de reproducir con el identificador de un álbum
- **THEN** el servidor ordena a Kodi abrir ese álbum y confirma el resultado

#### Scenario: Encolar una canción

- **WHEN** el agente invoca la tool de encolar con el identificador de una canción
- **THEN** el servidor añade esa canción a la playlist de Kodi y confirma el resultado

### Requirement: Tools de mando a distancia

El sistema SHALL ofrecer tools que repliquen las acciones del mando a distancia de Kodi (navegación direccional, seleccionar, atrás, inicio, menú contextual, información). Estas peticiones SHALL dirigirse al canal del mando que Kodi espera.

#### Scenario: Navegar con el mando

- **WHEN** el agente invoca una tool de navegación (arriba, abajo, izquierda, derecha o seleccionar)
- **THEN** el servidor emite la acción de `Input` correspondiente a Kodi y confirma el resultado

### Requirement: Tools de mantenimiento de biblioteca

El sistema SHALL ofrecer tools para escanear y para limpiar la biblioteca de audio y la de vídeo de Kodi. Escanear solo añade items nuevos. Limpiar borra los items cuyo fichero ya no existe, y con una fuente desmontada eso vaciaría la biblioteca, así que el sistema SHALL exigir una confirmación explícita para limpiar y NO SHALL enviar la orden de limpieza a Kodi sin ella. Ambas operaciones SHALL indicar que se han iniciado, no que han terminado, porque Kodi las ejecuta en segundo plano.

#### Scenario: Escanear la biblioteca de audio

- **WHEN** el agente invoca la tool de escaneo de audio
- **THEN** el servidor ordena a Kodi iniciar el escaneo de la biblioteca de audio y responde que se ha iniciado

#### Scenario: Limpiar con confirmación

- **WHEN** el agente invoca la tool de limpieza de una biblioteca con la confirmación explícita
- **THEN** el servidor ordena a Kodi iniciar la limpieza de esa biblioteca y responde que se ha iniciado

#### Scenario: Limpiar sin confirmación

- **WHEN** el agente invoca la tool de limpieza sin la confirmación explícita
- **THEN** el servidor rechaza la petición explicando que hay que comprobar antes que las fuentes están montadas y no envía nada a Kodi

### Requirement: Tools de favoritos

El sistema SHALL ofrecer tools para listar los favoritos guardados en Kodi, para marcar como favorito lo que se está reproduciendo y para quitarlo de favoritos. Marcar un favorito SHALL guardar el título, la ruta y, si existe, la carátula del item actual. Dado que Kodi alterna el estado de un favorito cada vez que se le ordena guardarlo, el sistema SHALL comprobar el estado actual antes de escribir, de modo que marcar un item que ya es favorito NO lo quite y quitar un item que no lo es NO lo añada, y SHALL verificar después que el cambio ocurrió, informando de un error si Kodi aceptó la orden sin aplicarla. Si no hay nada reproduciéndose, o el item no tiene ruta, el sistema NO SHALL escribir ningún favorito y SHALL indicar el motivo.

#### Scenario: Marcar lo que suena como favorito

- **WHEN** el agente invoca la tool de marcar favorito mientras suena una canción con ruta que no es favorita
- **THEN** el servidor guarda esa canción como favorito de Kodi con su título y su ruta y confirma el resultado

#### Scenario: Marcar algo que ya es favorito

- **WHEN** el agente invoca la tool de marcar favorito y lo que suena ya es favorito
- **THEN** el servidor no escribe nada, el favorito sigue guardado y se indica que ya lo era

#### Scenario: Quitar de favoritos lo que suena

- **WHEN** el agente invoca la tool de quitar favorito mientras suena un item que es favorito
- **THEN** el servidor lo quita de los favoritos de Kodi y confirma el resultado

#### Scenario: Quitar algo que no es favorito

- **WHEN** el agente invoca la tool de quitar favorito y lo que suena no es favorito
- **THEN** el servidor no escribe nada y se indica que no estaba en favoritos

#### Scenario: No hay nada que marcar ni quitar

- **WHEN** el agente invoca la tool de marcar o quitar favorito sin reproducción activa
- **THEN** el servidor no escribe ningún favorito y responde que no hay nada reproduciéndose

#### Scenario: Listar favoritos con ninguno guardado

- **WHEN** el agente lista los favoritos y Kodi no tiene ninguno
- **THEN** el servidor devuelve una lista vacía con total cero

### Requirement: Errores de Kodi legibles

Dado que Kodi responde a los rechazos con HTTP 200 y el fallo dentro del cuerpo, el sistema SHALL detectar ese error y SHALL devolverlo al agente como un error de la tool con el mensaje y el código que dio Kodi, en lugar de darlo por correcto.

#### Scenario: Kodi rechaza una petición

- **WHEN** una tool emite una petición que Kodi rechaza
- **THEN** el servidor devuelve un error de la tool que incluye el mensaje y el código de Kodi

### Requirement: Datos de lo que suena y filtros
El estado de reproducción SHALL incluir el género y, si Kodi lo tiene, el MBID como `recording_mbid`. Un listado con un id y un filtro de texto MUST devolver error en lugar de ignorar el texto.

#### Scenario: Id con texto
- **WHEN** se listan canciones con `genreid` y `search`
- **THEN** la tool devuelve un error y no consulta a Kodi

### Requirement: Listados compactos
El servidor SHALL devolver de cada canción solo su identificador y su título, y cada género como `id:nombre`, para que quepan en el contexto del modelo.

#### Scenario: Canciones
- **WHEN** se listan canciones
- **THEN** cada una trae `songid` y `title`, sin ruta de archivo

#### Scenario: Géneros
- **WHEN** se listan géneros de audio o de vídeo
- **THEN** cada uno llega como `id:nombre`
