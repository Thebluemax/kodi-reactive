# Spec Delta

## Purpose

Permite a una persona ver, dentro de la aplicación, el historial de escuchas y las estadísticas asociados a su nombre de usuario de ListenBrainz, en modo solo lectura sobre la API pública y sin escribir jamás datos en el servicio.

## ADDED Requirements

### Requirement: Configurar el nombre de usuario de ListenBrainz

El sistema SHALL permitir guardar, editar y borrar un único nombre de usuario de ListenBrainz, y SHALL persistirlo localmente entre sesiones. El nombre de usuario es el único dato que el usuario aporta y el único que se envía a ListenBrainz.

#### Scenario: Guardar un nombre de usuario

- **WHEN** la persona introduce un nombre de usuario y confirma
- **THEN** el sistema lo persiste localmente
- **AND** las vistas de historial y estadísticas pasan a consultar ese usuario

#### Scenario: Cambiar el nombre de usuario

- **WHEN** ya hay un usuario guardado y la persona introduce otro distinto
- **THEN** el sistema reemplaza el valor persistido
- **AND** vuelve a cargar historial y estadísticas para el nuevo usuario

#### Scenario: Borrar el nombre de usuario

- **WHEN** la persona borra el nombre de usuario guardado
- **THEN** el sistema elimina el valor persistido
- **AND** la sección vuelve al estado "sin usuario configurado"

### Requirement: Acceso de solo lectura a la API pública

El sistema SHALL acceder a ListenBrainz únicamente mediante la API pública por HTTPS y únicamente con operaciones de lectura. El sistema MUST NOT enviar escuchas, MUST NOT llamar a ningún endpoint de escritura o envío, y MUST NOT usar token ni credencial de autenticación.

#### Scenario: Solo se emiten lecturas

- **WHEN** la sección obtiene historial o estadísticas
- **THEN** todas las peticiones a ListenBrainz son de lectura (equivalentes a GET)
- **AND** ninguna petición incluye token de autenticación ni cuerpo de envío de datos

#### Scenario: Independiente de la conexión con Kodi

- **WHEN** Kodi no está conectado o no está disponible
- **THEN** el historial y las estadísticas de ListenBrainz siguen pudiéndose cargar
- **AND** las peticiones no pasan por el canal JSON-RPC ni por el WebSocket de Kodi

### Requirement: URL de proxy configurable

Dado que ListenBrainz no envía cabeceras CORS, el sistema SHALL permitir configurar y persistir una URL de proxy opcional a través de la cual enrutar las lecturas. Cuando no haya proxy configurado, el sistema SHALL llamar directamente al valor por defecto del entorno.

#### Scenario: Con proxy configurado

- **WHEN** hay una URL de proxy guardada
- **THEN** las peticiones a ListenBrainz se dirigen a esa URL
- **AND** el cambio aplica sin recargar la aplicación

#### Scenario: Sin proxy configurado

- **WHEN** no hay URL de proxy guardada
- **THEN** las peticiones usan la base por defecto del entorno

### Requirement: Ver el historial de escuchas

El sistema SHALL mostrar el historial de escuchas recientes del usuario configurado, con al menos artista, título y marca de tiempo por escucha, y SHALL permitir cargar escuchas más antiguas de forma paginada.

#### Scenario: Mostrar escuchas recientes

- **WHEN** hay un usuario configurado con escuchas públicas
- **THEN** el sistema muestra una lista de escuchas recientes, de la más nueva a la más antigua
- **AND** cada escucha muestra artista, título y cuándo se escuchó

#### Scenario: Cargar escuchas más antiguas

- **WHEN** la persona pide ver más del historial
- **THEN** el sistema añade escuchas anteriores a las ya mostradas
- **AND** no duplica escuchas ya presentes

### Requirement: Ver estadísticas con rango temporal

El sistema SHALL mostrar las estadísticas del usuario configurado —top de artistas, top de álbumes (releases), top de grabaciones (recordings) y actividad de escucha— y SHALL permitir elegir el rango temporal entre semana, mes, año y todo el histórico.

#### Scenario: Mostrar los tops

- **WHEN** hay un usuario configurado con estadísticas disponibles
- **THEN** el sistema muestra el top de artistas, de álbumes y de grabaciones
- **AND** muestra la actividad de escucha del rango seleccionado

#### Scenario: Cambiar el rango temporal

- **WHEN** la persona cambia el rango (semana, mes, año o todo)
- **THEN** el sistema recarga las estadísticas para ese rango

### Requirement: Estados vacíos y de error

El sistema SHALL distinguir y comunicar con claridad los casos en que no hay usuario configurado, el usuario no existe o tiene los datos en privado, el usuario aún no tiene datos, y el fallo de red o de la API.

#### Scenario: Sin usuario configurado

- **WHEN** no hay ningún nombre de usuario guardado
- **THEN** el sistema invita a introducir uno en lugar de intentar cargar datos

#### Scenario: Usuario inexistente o privado

- **WHEN** ListenBrainz responde que el usuario no existe o no expone datos
- **THEN** el sistema lo indica sin presentarlo como un fallo de red

#### Scenario: Usuario sin datos todavía

- **WHEN** el usuario existe pero no tiene escuchas o estadísticas
- **THEN** el sistema muestra un estado vacío que lo explica

#### Scenario: Fallo de red o de la API

- **WHEN** una petición a ListenBrainz falla o no responde
- **THEN** el sistema muestra un estado de error
- **AND** ofrece reintentar sin perder el nombre de usuario guardado
