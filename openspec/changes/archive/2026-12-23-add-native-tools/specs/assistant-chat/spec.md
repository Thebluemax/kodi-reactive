# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: Usar las tools del servidor MCP`
- TO: `### Requirement: Usar las tools`

## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: Turno sin respuesta
Si el modelo termina sin texto y sin pedir ninguna tool, el sistema SHALL decirlo en la conversación.

#### Scenario: Respuesta vacía
- **WHEN** el modelo agota su respuesta sin escribir nada ni pedir una tool
- **THEN** el chat muestra un mensaje que lo indica y queda listo para otro intento
