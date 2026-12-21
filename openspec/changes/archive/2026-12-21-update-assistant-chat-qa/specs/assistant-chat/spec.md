## ADDED Requirements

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
