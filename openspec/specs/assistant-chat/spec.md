# assistant-chat Specification

## Purpose
Permitir hablar con un modelo de lenguaje local (Ollama) desde la propia app y que este ejecute acciones en Kodi y ListenBrainz a través de las tools de un servidor MCP, con el usuario al mando de qué tools se ofrecen y de qué acciones sensibles se ejecutan.

## Requirements

### Requirement: Conversar con un modelo de lenguaje en streaming

El sistema SHALL ofrecer un chat en el que el usuario escribe un mensaje y recibe la respuesta de un modelo de lenguaje a medida que se genera, servido por el proveedor configurado: Ollama o un servidor compatible con la API de Chat Completions de OpenAI. Cuando el modelo emita razonamiento aparte de la respuesta, el sistema SHALL mostrarlo plegado y no mezclarlo con la respuesta. El usuario SHALL poder interrumpir una generación en curso.

#### Scenario: Respuesta en streaming

- **WHEN** el usuario envía un mensaje y el modelo responde con texto
- **THEN** la respuesta aparece progresivamente en la conversación, sin esperar a que termine

#### Scenario: Respuesta en streaming con un servidor OpenAI-compatible

- **WHEN** el proveedor activo es un servidor OpenAI-compatible y el usuario envía un mensaje
- **THEN** la respuesta aparece progresivamente en la conversación, igual que con Ollama

#### Scenario: Razonamiento del modelo

- **WHEN** el modelo emite razonamiento además de la respuesta
- **THEN** el razonamiento se muestra plegado, separado de la respuesta, y el usuario puede desplegarlo

#### Scenario: Interrumpir la generación

- **WHEN** el usuario interrumpe una respuesta en curso
- **THEN** la generación se detiene, lo ya recibido se conserva en la conversación y el chat queda listo para otro mensaje

### Requirement: Usar las tools

El sistema SHALL ofrecer al modelo las tools nativas de la app y las del servidor MCP si está configurado y, cuando el modelo pida ejecutar una, SHALL ejecutarla donde corresponda (en la app o en el servidor MCP) y devolver su resultado al modelo, repitiendo hasta que el modelo conteste con texto. Cada ejecución de tool SHALL mostrarse en la conversación con su nombre, sus argumentos y su resultado. Si una tool devuelve un error, el sistema SHALL entregárselo al modelo como resultado, sin interrumpir la conversación.

#### Scenario: El modelo pide una tool

- **WHEN** el modelo responde con una petición de ejecutar una tool
- **THEN** el sistema la ejecuta, muestra la llamada y su resultado en la conversación y entrega el resultado al modelo para que continúe

#### Scenario: Varias tools en un mismo turno

- **WHEN** el modelo necesita encadenar tools (p. ej., buscar un artista y después reproducir sus canciones)
- **THEN** el sistema ejecuta cada una en orden, devolviendo cada resultado al modelo, hasta que el modelo conteste con texto

#### Scenario: Una tool devuelve un error

- **WHEN** una tool responde con un error
- **THEN** el error se muestra en la conversación y se entrega al modelo como resultado, y la conversación continúa

### Requirement: Límite de iteraciones por turno

El sistema SHALL limitar el número de rondas de tools de un mismo turno para evitar bucles en los que el modelo pide tools indefinidamente. Al alcanzar el límite, el sistema SHALL detenerse e informar al usuario.

#### Scenario: El modelo no termina de pedir tools

- **WHEN** el modelo sigue pidiendo tools tras alcanzar el máximo de rondas del turno
- **THEN** el sistema deja de ejecutar tools, informa al usuario de que se alcanzó el límite y devuelve el control al usuario

### Requirement: Selección de tools por grupos

El sistema SHALL agrupar las tools por función (reproducción, biblioteca, cola, mando, favoritos de Kodi, mantenimiento de la biblioteca, lectura de ListenBrainz y escritura de ListenBrainz) y SHALL ofrecer al modelo únicamente las de los grupos activos. Por defecto SHALL estar activo solo reproducción, biblioteca y cola. El usuario SHALL poder activar y desactivar grupos. Si el modelo pide una tool que no se le ofreció, el sistema NO SHALL ejecutarla y SHALL devolverle un resultado que lo indique. Una tool que el sistema no sepa asignar a ningún grupo conocido SHALL quedar en un grupo adicional desactivado por defecto y SHALL tratarse como sensible, de modo que las tools que se añadan al servidor MCP más adelante no se ejecuten sin confirmación.

#### Scenario: Grupos por defecto

- **WHEN** el usuario abre el asistente por primera vez
- **THEN** solo se ofrecen al modelo las tools de reproducción, biblioteca y cola

#### Scenario: Activar un grupo

- **WHEN** el usuario activa el grupo de favoritos de Kodi
- **THEN** a partir del siguiente mensaje se ofrecen al modelo también las tools de ese grupo

#### Scenario: Una tool que el sistema no reconoce

- **WHEN** el servidor MCP ofrece una tool que no pertenece a ningún grupo conocido
- **THEN** esa tool no se ofrece al modelo por defecto y, si el usuario activa su grupo, pide confirmación antes de ejecutarse

#### Scenario: El modelo pide una tool no ofrecida

- **WHEN** el modelo pide una tool de un grupo desactivado
- **THEN** el sistema no la ejecuta y devuelve al modelo un resultado que indica que esa tool no está disponible

### Requirement: Confirmación de las acciones sensibles

Antes de ejecutar una tool sensible, el sistema SHALL pedir confirmación al usuario mostrando el nombre de la tool y sus argumentos, y NO SHALL ejecutarla hasta que el usuario la acepte. Son sensibles la limpieza y el escaneo de la biblioteca, vaciar o quitar elementos de la cola de reproducción, y cualquier escritura en ListenBrainz. Si el usuario rechaza, el sistema SHALL entregar al modelo un resultado que indique que el usuario rechazó la acción, y la conversación SHALL continuar. Las lecturas y el control de la reproducción NO SHALL pedir confirmación.

#### Scenario: El usuario acepta una acción sensible

- **WHEN** el modelo pide limpiar la biblioteca y el usuario confirma
- **THEN** el sistema ejecuta la tool y entrega su resultado al modelo

#### Scenario: El usuario rechaza una acción sensible

- **WHEN** el modelo pide borrar una playlist de ListenBrainz y el usuario rechaza
- **THEN** la tool no se ejecuta, el modelo recibe un resultado que indica que el usuario rechazó la acción y la conversación continúa

#### Scenario: Una acción no sensible no pide confirmación

- **WHEN** el modelo pide pausar la reproducción o listar canciones
- **THEN** el sistema ejecuta la tool sin pedir confirmación

### Requirement: Resultados acotados

Dado que el contexto de un modelo pequeño es limitado, el sistema SHALL acotar el tamaño del resultado de cada tool antes de entregárselo al modelo. Cuando un resultado se recorte, el sistema SHALL indicarlo en el propio resultado para que el modelo sepa que está incompleto.

#### Scenario: Resultado demasiado largo

- **WHEN** una tool devuelve un resultado que supera el tamaño máximo
- **THEN** al modelo se le entrega el resultado recortado junto con una indicación de que se recortó

### Requirement: Configuración del asistente

El sistema SHALL permitir configurar el proveedor del modelo (Ollama u OpenAI-compatible), la URL de Ollama, la URL base y la API key opcional del servidor OpenAI-compatible, el modelo de cada proveedor, la URL del servidor MCP, el token del servidor MCP, el token de usuario de ListenBrainz y los grupos de tools activos, y SHALL conservar esa configuración en el navegador entre sesiones. El proveedor por defecto SHALL ser Ollama. El sistema NO SHALL asumir una URL de Ollama ni una URL base OpenAI-compatible por defecto en producción, porque el navegador puede estar en un dispositivo distinto al que ejecuta el modelo. Si falta la URL del proveedor activo, el sistema SHALL pedir al usuario que la configure en lugar de intentar conectar. La URL y el token del servidor MCP son opcionales y el MCP SHALL usarse solo si están ambos. La API key es opcional: su ausencia NO SHALL impedir usar el asistente. El token de ListenBrainz es opcional, NO SHALL mostrarse en claro y los ajustes SHALL advertir de que se guarda en el navegador sin cifrar. El token y la API key NO SHALL mostrarse en claro; el token SHALL enviarse únicamente al servidor MCP configurado y la API key únicamente al servidor OpenAI-compatible configurado. Los ajustes SHALL advertir de que la API key se guarda en el navegador.

#### Scenario: Asistente sin configurar

- **WHEN** el usuario abre el asistente sin haber configurado la URL del proveedor activo
- **THEN** el chat indica qué falta y cómo configurarlo, y no intenta ninguna conexión

#### Scenario: Asistente sin servidor MCP

- **WHEN** el usuario tiene configurado el proveedor y no la URL ni el token del MCP
- **THEN** el asistente se considera configurado y no intenta conectar con ningún MCP

#### Scenario: Servidor OpenAI-compatible sin API key

- **WHEN** el proveedor activo es OpenAI-compatible, tiene URL base y no tiene API key
- **THEN** el asistente se considera configurado y la petición se envía sin cabecera de autorización

#### Scenario: Cambiar de proveedor

- **WHEN** el usuario cambia de proveedor con el asistente ya abierto
- **THEN** las siguientes peticiones y la lista de modelos usan el nuevo proveedor, con el modelo que el usuario eligió para él

#### Scenario: La configuración se conserva

- **WHEN** el usuario configura el asistente y recarga la app
- **THEN** la configuración sigue ahí

#### Scenario: El token no se muestra

- **WHEN** el usuario consulta los ajustes del asistente con un token o una API key ya guardados
- **THEN** ninguno de los dos aparece en claro

### Requirement: Elegir modelo entre los disponibles

El sistema SHALL listar los modelos que ofrece el proveedor configurado y SHALL permitir elegir uno. Con Ollama, SHALL indicar cuáles declaran soporte de tools y el modelo por defecto SHALL ser `qwen3:8b`; si el modelo elegido no declara soporte de tools, el sistema SHALL avisar al usuario de que no podrá ejecutar acciones. Un servidor OpenAI-compatible no declara capacidades, así que sus modelos SHALL tratarse como capaces de usar tools, sin aviso, y no tendrán modelo por defecto: el usuario elige uno de la lista. Si no se puede obtener la lista, el sistema SHALL permitir escribir el nombre del modelo a mano.

#### Scenario: Listar modelos

- **WHEN** el usuario abre el selector de modelo con Ollama como proveedor
- **THEN** ve los modelos instalados en Ollama, con una indicación de cuáles soportan tools

#### Scenario: Listar modelos de un servidor OpenAI-compatible

- **WHEN** el usuario abre el selector de modelo con un servidor OpenAI-compatible como proveedor
- **THEN** ve los modelos que devuelve el servidor, sin indicación de capacidades

#### Scenario: Modelo sin soporte de tools

- **WHEN** el usuario elige en Ollama un modelo que no declara soporte de tools
- **THEN** el sistema le avisa de que ese modelo no podrá ejecutar acciones

#### Scenario: El servidor no lista modelos

- **WHEN** el servidor OpenAI-compatible no ofrece lista de modelos o esta falla
- **THEN** el usuario puede escribir el nombre del modelo a mano y usarlo

### Requirement: Errores de conexión comprensibles

El sistema SHALL indicar qué servicio ha fallado, el proveedor del modelo (Ollama o el servidor OpenAI-compatible) o el servidor MCP, cuando no pueda conectar. Un fallo del servidor MCP SHALL mostrarse como aviso sin cortar el turno. Si el servidor MCP rechaza el token, el sistema SHALL indicar que el token no es válido. Si el servidor OpenAI-compatible rechaza la API key (HTTP 401), SHALL indicar que la API key no es válida; ante un HTTP 429 SHALL indicar que se superó el límite de peticiones o la cuota, y ante un HTTP 404 SHALL sugerir comprobar la URL base y el nombre del modelo. Cuando el fallo pueda deberse a la red o a que el servidor no admita el origen de la app (CORS), el sistema SHALL decirlo así, con la pista de qué comprobar, en lugar de un error genérico.

#### Scenario: Ollama no responde

- **WHEN** el usuario envía un mensaje y no se puede contactar con Ollama
- **THEN** el chat indica que falla Ollama y sugiere comprobar la URL y que Ollama admita el origen de la app

#### Scenario: Servidor OpenAI-compatible inaccesible

- **WHEN** el proveedor activo es OpenAI-compatible y no se puede contactar con él
- **THEN** el chat indica que falla el servidor OpenAI-compatible y sugiere comprobar la URL base y que el servidor admita el origen de la app (CORS)

#### Scenario: API key inválida

- **WHEN** el servidor OpenAI-compatible responde con HTTP 401
- **THEN** el chat indica que la API key no es válida y sugiere revisarla en los ajustes

#### Scenario: Límite de peticiones

- **WHEN** el servidor OpenAI-compatible responde con HTTP 429
- **THEN** el chat indica que se superó el límite de peticiones o la cuota

#### Scenario: Token del MCP inválido

- **WHEN** el servidor MCP rechaza el token configurado
- **THEN** el chat avisa de que el token del servidor MCP no es válido y el turno sigue con las tools nativas

#### Scenario: Servidor MCP inaccesible

- **WHEN** no se puede contactar con el servidor MCP
- **THEN** el chat avisa de que falla el servidor MCP, sugiere comprobar la URL y que el servidor admita el origen de la app, y el turno sigue con las tools nativas

### Requirement: Conversación efímera

El sistema SHALL empezar cada sesión con una conversación vacía y NO SHALL conservar la conversación entre recargas. El usuario SHALL poder empezar una conversación nueva, que descarta el contexto anterior.

#### Scenario: Nueva conversación

- **WHEN** el usuario empieza una conversación nueva
- **THEN** el historial se vacía y el modelo no recibe nada de lo anterior

### Requirement: Carga bajo demanda

El sistema SHALL cargar el asistente y sus dependencias solo cuando el usuario lo abre, como sección o como columna lateral, de modo que no aumenten el tamaño de la carga inicial de la app.

#### Scenario: La app arranca sin el asistente

- **WHEN** el usuario abre la app y no abre el asistente
- **THEN** el código del asistente y del cliente MCP no se descarga

### Requirement: Contexto del modelo protegido

El sistema SHALL proteger la ventana de contexto del modelo para que un turno nunca llegue a recortar en silencio las instrucciones ni las definiciones de las tools. Para ello NO SHALL reenviar al modelo el razonamiento de los turnos anteriores (solo el del turno en curso, mientras el modelo encadena tools) y SHALL fijar un tope de tokens generados por respuesta, razonamiento incluido, de modo que una respuesta que no termina no consuma la ventana.

#### Scenario: Conversación larga con razonamiento acumulado

- **WHEN** la conversación contiene varios turnos anteriores con razonamiento del modelo y el usuario envía un mensaje nuevo
- **THEN** la petición al modelo no incluye el razonamiento de los turnos anteriores y las tools ofrecidas siguen llegándole completas

#### Scenario: Razonamiento del turno en curso

- **WHEN** el modelo pide una tool y el sistema le devuelve su resultado dentro del mismo turno
- **THEN** la nueva petición conserva el razonamiento con el que el modelo pidió esa tool

#### Scenario: Respuesta que no termina

- **WHEN** el modelo genera una respuesta que alcanza el tope de tokens sin llamar a ninguna tool ni concluir
- **THEN** el sistema detiene esa generación y devuelve el control al usuario, conservando lo recibido hasta ese punto

### Requirement: Formato en línea de las respuestas

El sistema SHALL mostrar el formato en línea que emiten los modelos —negrita (`**x**`), cursiva (`*x*`), negrita con cursiva (`***x***`) y código (`` `x` ``)— sin mostrar los marcadores. El sistema NO SHALL interpretar HTML presente en la respuesta: lo mostrará como texto. Un marcador sin cerrar, como el de una respuesta a medias en streaming, SHALL mostrarse como texto hasta que llegue su cierre.

#### Scenario: Respuesta con negrita y código

- **WHEN** el modelo responde con `**12** discos y la tool kodi_stop`, con la tool entre comillas invertidas
- **THEN** la respuesta muestra «12» en negrita y la tool como código, sin asteriscos ni comillas invertidas

#### Scenario: Asterisco que no es formato

- **WHEN** la respuesta contiene un asterisco de lista o de multiplicación (`* uno`, `4 * 3 * 2`)
- **THEN** el asterisco se muestra tal cual

#### Scenario: HTML en la respuesta

- **WHEN** la respuesta contiene etiquetas HTML como `<img src=x onerror=...>`
- **THEN** se muestran como texto y no se ejecutan ni se insertan como elementos

### Requirement: Turno sin respuesta
Si el modelo termina sin texto y sin pedir ninguna tool, el sistema SHALL decirlo en la conversación.

#### Scenario: Respuesta vacía
- **WHEN** el modelo agota su respuesta sin escribir nada ni pedir una tool
- **THEN** el chat muestra un mensaje que lo indica y queda listo para otro intento

### Requirement: Columna lateral en pantalla ancha
En una ventana de 1200 px de ancho o más, el sistema SHALL mostrar el asistente como una columna a la derecha del contenido, que se abre y se cierra con el icono de chat sin cambiar de sección. La columna NO SHALL tapar el contenido ni la barra de reproducción. En ventanas más estrechas SHALL seguir siendo una página.

#### Scenario: Abrir la columna
- **WHEN** el usuario pulsa el icono de chat estando en música, en pantalla ancha
- **THEN** la columna aparece a la derecha, la música sigue a la vista y la barra de reproducción no se oculta

#### Scenario: Pantalla estrecha
- **WHEN** el usuario pulsa el icono de chat en un móvil
- **THEN** se abre la página del asistente, como hasta ahora

#### Scenario: Enlace directo al asistente en pantalla ancha
- **WHEN** el usuario abre la dirección del asistente en pantalla ancha
- **THEN** ve el contenido con la columna abierta, no dos asistentes

### Requirement: La conversación sigue a la columna
La conversación y el turno en curso SHALL conservarse al cambiar de sección y al cerrar y volver a abrir la columna. Una confirmación pendiente SHALL seguir esperando.

#### Scenario: Navegar con una conversación
- **WHEN** el usuario cambia de sección o cierra y reabre la columna
- **THEN** ve los mismos mensajes y la respuesta en curso no se interrumpe

#### Scenario: Cambiar el ancho de la ventana
- **WHEN** la ventana pasa de ancha a estrecha, o al revés
- **THEN** la conversación es la misma
