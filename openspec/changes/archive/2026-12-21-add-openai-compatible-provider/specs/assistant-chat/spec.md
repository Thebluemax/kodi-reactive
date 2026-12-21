## RENAMED Requirements

- FROM: `### Requirement: Conversar con un modelo de Ollama en streaming`
- TO: `### Requirement: Conversar con un modelo de lenguaje en streaming`

- FROM: `### Requirement: Elegir modelo entre los instalados`
- TO: `### Requirement: Elegir modelo entre los disponibles`

## MODIFIED Requirements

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

### Requirement: Configuración del asistente

El sistema SHALL permitir configurar el proveedor del modelo (Ollama u OpenAI-compatible), la URL de Ollama, la URL base y la API key opcional del servidor OpenAI-compatible, el modelo de cada proveedor, la URL del servidor MCP, el token del servidor MCP y los grupos de tools activos, y SHALL conservar esa configuración en el navegador entre sesiones. El proveedor por defecto SHALL ser Ollama. El sistema NO SHALL asumir una URL de Ollama ni una URL base OpenAI-compatible por defecto en producción, porque el navegador puede estar en un dispositivo distinto al que ejecuta el modelo. Si falta la URL del proveedor activo o la del servidor MCP, el sistema SHALL pedir al usuario que las configure en lugar de intentar conectar. La API key es opcional: su ausencia NO SHALL impedir usar el asistente. El token y la API key NO SHALL mostrarse en claro; el token SHALL enviarse únicamente al servidor MCP configurado y la API key únicamente al servidor OpenAI-compatible configurado. Los ajustes SHALL advertir de que la API key se guarda en el navegador.

#### Scenario: Asistente sin configurar

- **WHEN** el usuario abre el asistente sin haber configurado la URL del proveedor activo o la del servidor MCP
- **THEN** el chat indica qué falta y cómo configurarlo, y no intenta ninguna conexión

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

El sistema SHALL indicar qué servicio ha fallado, el proveedor del modelo (Ollama o el servidor OpenAI-compatible) o el servidor MCP, cuando no pueda conectar. Si el servidor MCP rechaza el token, el sistema SHALL indicar que el token no es válido. Si el servidor OpenAI-compatible rechaza la API key (HTTP 401), SHALL indicar que la API key no es válida; ante un HTTP 429 SHALL indicar que se superó el límite de peticiones o la cuota, y ante un HTTP 404 SHALL sugerir comprobar la URL base y el nombre del modelo. Cuando el fallo pueda deberse a la red o a que el servidor no admita el origen de la app (CORS), el sistema SHALL decirlo así, con la pista de qué comprobar, en lugar de un error genérico.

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
- **THEN** el chat indica que el token del servidor MCP no es válido

#### Scenario: Servidor MCP inaccesible

- **WHEN** no se puede contactar con el servidor MCP
- **THEN** el chat indica que falla el servidor MCP y sugiere comprobar la URL y que el servidor admita el origen de la app
