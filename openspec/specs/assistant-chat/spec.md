# assistant-chat Specification

## Purpose
Permitir hablar con un modelo de lenguaje local (Ollama) desde la propia app y que este ejecute acciones en Kodi y ListenBrainz a través de las tools de un servidor MCP, con el usuario al mando de qué tools se ofrecen y de qué acciones sensibles se ejecutan.

## Requirements

### Requirement: Conversar con un modelo de Ollama en streaming

El sistema SHALL ofrecer un chat en el que el usuario escribe un mensaje y recibe la respuesta de un modelo de Ollama a medida que se genera. Cuando el modelo emita razonamiento aparte de la respuesta, el sistema SHALL mostrarlo plegado y no mezclarlo con la respuesta. El usuario SHALL poder interrumpir una generación en curso.

#### Scenario: Respuesta en streaming

- **WHEN** el usuario envía un mensaje y el modelo responde con texto
- **THEN** la respuesta aparece progresivamente en la conversación, sin esperar a que termine

#### Scenario: Razonamiento del modelo

- **WHEN** el modelo emite razonamiento además de la respuesta
- **THEN** el razonamiento se muestra plegado, separado de la respuesta, y el usuario puede desplegarlo

#### Scenario: Interrumpir la generación

- **WHEN** el usuario interrumpe una respuesta en curso
- **THEN** la generación se detiene, lo ya recibido se conserva en la conversación y el chat queda listo para otro mensaje

### Requirement: Usar las tools del servidor MCP

El sistema SHALL ofrecer al modelo las tools del servidor MCP configurado y, cuando el modelo pida ejecutar una, SHALL ejecutarla contra el servidor MCP y devolver su resultado al modelo, repitiendo hasta que el modelo conteste con texto. Cada ejecución de tool SHALL mostrarse en la conversación con su nombre, sus argumentos y su resultado. Si una tool devuelve un error, el sistema SHALL entregárselo al modelo como resultado, sin interrumpir la conversación.

#### Scenario: El modelo pide una tool

- **WHEN** el modelo responde con una petición de ejecutar una tool
- **THEN** el sistema la ejecuta contra el servidor MCP, muestra la llamada y su resultado en la conversación y entrega el resultado al modelo para que continúe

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

El sistema SHALL permitir configurar la URL de Ollama, el modelo, la URL del servidor MCP, el token del servidor MCP y los grupos de tools activos, y SHALL conservar esa configuración en el navegador entre sesiones. El sistema NO SHALL asumir una URL de Ollama por defecto en producción, porque el navegador puede estar en un dispositivo distinto al que ejecuta Ollama. Si falta la URL de Ollama o la del servidor MCP, el sistema SHALL pedir al usuario que las configure en lugar de intentar conectar. El token NO SHALL mostrarse en claro y SHALL enviarse únicamente al servidor MCP configurado.

#### Scenario: Asistente sin configurar

- **WHEN** el usuario abre el asistente sin haber configurado la URL de Ollama o la del servidor MCP
- **THEN** el chat indica qué falta y cómo configurarlo, y no intenta ninguna conexión

#### Scenario: La configuración se conserva

- **WHEN** el usuario configura el asistente y recarga la app
- **THEN** la configuración sigue ahí

#### Scenario: El token no se muestra

- **WHEN** el usuario consulta los ajustes del asistente con un token ya guardado
- **THEN** el token no aparece en claro

### Requirement: Elegir modelo entre los instalados

El sistema SHALL listar los modelos instalados en el Ollama configurado, indicar cuáles declaran soporte de tools y SHALL permitir elegir uno. El modelo por defecto SHALL ser `qwen3:8b`. Si el modelo elegido no declara soporte de tools, el sistema SHALL avisar al usuario de que no podrá ejecutar acciones.

#### Scenario: Listar modelos

- **WHEN** el usuario abre el selector de modelo
- **THEN** ve los modelos instalados en Ollama, con una indicación de cuáles soportan tools

#### Scenario: Modelo sin soporte de tools

- **WHEN** el usuario elige un modelo que no declara soporte de tools
- **THEN** el sistema le avisa de que ese modelo no podrá ejecutar acciones

### Requirement: Errores de conexión comprensibles

El sistema SHALL indicar qué servicio ha fallado, Ollama o el servidor MCP, cuando no pueda conectar. Si el servidor MCP rechaza el token, el sistema SHALL indicar que el token no es válido. Cuando el fallo pueda deberse a la red o a que el servidor no admita el origen de la app (CORS), el sistema SHALL decirlo así, con la pista de qué comprobar, en lugar de un error genérico.

#### Scenario: Ollama no responde

- **WHEN** el usuario envía un mensaje y no se puede contactar con Ollama
- **THEN** el chat indica que falla Ollama y sugiere comprobar la URL y que Ollama admita el origen de la app

#### Scenario: Token del MCP inválido

- **WHEN** el servidor MCP rechaza el token configurado
- **THEN** el chat indica que el token del servidor MCP no es válido

#### Scenario: Servidor MCP inaccesible

- **WHEN** no se puede contactar con el servidor MCP
- **THEN** el chat indica que falla el servidor MCP y sugiere comprobar la URL y que el servidor admita el origen de la app

### Requirement: Conversación efímera

El sistema SHALL empezar cada sesión con una conversación vacía y NO SHALL conservar la conversación entre recargas. El usuario SHALL poder empezar una conversación nueva, que descarta el contexto anterior.

#### Scenario: Nueva conversación

- **WHEN** el usuario empieza una conversación nueva
- **THEN** el historial se vacía y el modelo no recibe nada de lo anterior

### Requirement: Carga bajo demanda

El sistema SHALL cargar el asistente y sus dependencias solo cuando el usuario abre esa sección, de modo que no aumenten el tamaño de la carga inicial de la app.

#### Scenario: La app arranca sin el asistente

- **WHEN** el usuario abre la app y no entra en el asistente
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
