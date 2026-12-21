# mcp-browser-access Specification

## Purpose
Permitir que una app web alojada en otro origen use el servidor MCP desde el navegador, admitiendo únicamente los orígenes que el operador haya listado y sin debilitar la protección por token del endpoint.

## Requirements

### Requirement: Orígenes permitidos configurables

El sistema SHALL admitir peticiones de navegador solo desde los orígenes indicados en la variable de entorno `MCP_CORS_ORIGINS` (lista separada por comas). Para una petición de un origen listado, el sistema SHALL responder indicando ese mismo origen como permitido, no un comodín. El sistema NO SHALL admitir `*`: si la lista lo contiene, o contiene un valor que no sea un origen (esquema, host y puerto opcional, sin ruta), SHALL negarse a arrancar con un mensaje que nombre la variable.

#### Scenario: Origen listado

- **WHEN** un navegador hace una petición desde un origen que está en la lista
- **THEN** la respuesta lo declara como origen permitido, de modo que el navegador entrega la respuesta a la página

#### Scenario: Origen no listado

- **WHEN** un navegador hace una petición desde un origen que no está en la lista
- **THEN** la respuesta no declara ningún origen permitido

#### Scenario: Comodín en la configuración

- **WHEN** el servidor arranca con `*` en `MCP_CORS_ORIGINS`
- **THEN** el arranque falla con un mensaje que nombra `MCP_CORS_ORIGINS` y explica que debe listar orígenes concretos

#### Scenario: Valor que no es un origen

- **WHEN** el servidor arranca con un valor que incluye una ruta o no es una URL
- **THEN** el arranque falla con un mensaje que nombra `MCP_CORS_ORIGINS` y el valor erróneo

### Requirement: Petición previa del navegador (preflight)

El sistema SHALL responder con éxito a la petición previa `OPTIONS` de un origen listado, indicando los métodos `GET`, `POST`, `DELETE` y `OPTIONS` y permitiendo las cabeceras `Authorization`, `Content-Type`, `Mcp-Session-Id`, `Mcp-Protocol-Version` y `Last-Event-ID`. La petición previa NO SHALL exigir el token, porque el navegador no lo envía en ella.

#### Scenario: Preflight de un origen listado

- **WHEN** un navegador envía la petición previa desde un origen listado, pidiendo usar `Authorization` y `Content-Type`
- **THEN** el servidor responde con éxito, sin exigir el token, autorizando esos métodos y cabeceras

#### Scenario: Preflight de un origen no listado

- **WHEN** un navegador envía la petición previa desde un origen que no está en la lista
- **THEN** el servidor no autoriza ni el origen ni las cabeceras pedidas

### Requirement: Identificador de sesión legible por la página

El sistema SHALL exponer la cabecera `Mcp-Session-Id` de sus respuestas a los orígenes listados, porque sin ello el cliente MCP del navegador no puede leerla y no puede continuar la sesión.

#### Scenario: El cliente lee la sesión

- **WHEN** un cliente de un origen listado inicia una sesión MCP
- **THEN** la respuesta declara `Mcp-Session-Id` como cabecera legible por la página

### Requirement: La protección por token no cambia

El sistema SHALL seguir exigiendo el token del endpoint a toda petición real, venga o no de un origen listado. Una petición de un origen listado sin token válido SHALL recibir el rechazo `401` **junto con** las cabeceras de CORS, para que la página pueda leer el rechazo y mostrarlo en lugar de un fallo de red genérico.

#### Scenario: Origen listado sin token

- **WHEN** una petición de un origen listado llega sin token o con un token incorrecto
- **THEN** el servidor responde `401` e incluye las cabeceras de CORS, de modo que la página puede leer el estado

#### Scenario: Origen listado con token

- **WHEN** una petición de un origen listado llega con un token válido
- **THEN** el servidor la atiende con normalidad

### Requirement: Sin configuración, sin cambios

El sistema NO SHALL añadir ninguna cabecera de CORS cuando `MCP_CORS_ORIGINS` no esté definida o esté vacía, de modo que el comportamiento del servidor sea el mismo que antes de esta capacidad.

#### Scenario: Variable ausente

- **WHEN** el servidor arranca sin `MCP_CORS_ORIGINS` y recibe una petición con cabecera de origen
- **THEN** la respuesta no incluye ninguna cabecera de CORS
