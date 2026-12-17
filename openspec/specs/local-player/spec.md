# local-player Specification

## Purpose

Reproducir en el navegador, en el dispositivo que corre la app, pistas de la biblioteca musical de Kodi, con una cola y controles de transporte propios, sin alterar la reproducción de Kodi.

## Requirements

### Requirement: Reproducir una pista en el navegador

El sistema SHALL reproducir el audio de una pista de la biblioteca de Kodi en el navegador mediante un elemento de audio HTML5, obteniendo una URL HTTP reproducible servida por el propio Kodi. La reproducción local SHALL ser independiente del reproductor de Kodi: iniciar, pausar o parar en el navegador no SHALL alterar lo que Kodi esté reproduciendo.

#### Scenario: Iniciar la reproducción de una pista

- **WHEN** el usuario elige reproducir una pista en el reproductor local
- **THEN** el sistema resuelve su URL de streaming y empieza a sonar en el navegador
- **AND** el reproductor de Kodi no cambia su estado

#### Scenario: Pausar y reanudar

- **WHEN** hay una pista sonando y el usuario pulsa pausa
- **THEN** el audio se pausa en el navegador
- **AND** al pulsar reproducir continúa desde la misma posición

### Requirement: Cola de reproducción

El sistema SHALL mantener una cola de pistas a la que el usuario puede añadir pistas, álbumes o selecciones desde el navegador de biblioteca musical existente. El sistema SHALL avanzar automáticamente a la siguiente pista al terminar la actual y SHALL permitir ir a la anterior y a la siguiente manualmente.

#### Scenario: Encolar desde la biblioteca

- **WHEN** el usuario añade un álbum o una pista al reproductor local desde el navegador de biblioteca
- **THEN** esas pistas se añaden a la cola en orden
- **AND** si no había nada sonando, empieza a reproducirse la primera

#### Scenario: Avance automático al terminar

- **WHEN** una pista termina y hay una siguiente en la cola
- **THEN** el sistema reproduce automáticamente la siguiente

#### Scenario: Anterior y siguiente manuales

- **WHEN** el usuario pulsa siguiente o anterior
- **THEN** el sistema salta a la pista correspondiente de la cola y la reproduce

### Requirement: Controles de transporte y posición

El sistema SHALL ofrecer controles de play/pausa, anterior, siguiente, volumen (incluido silenciar) y una barra de posición (seek) que refleje el tiempo transcurrido y la duración, y que permita saltar a una posición de la pista actual.

#### Scenario: Buscar dentro de la pista

- **WHEN** el usuario arrastra la barra de posición a un punto
- **THEN** la reproducción continúa desde ese punto

#### Scenario: Ajustar el volumen

- **WHEN** el usuario cambia el volumen del reproductor local
- **THEN** cambia el volumen del audio del navegador sin afectar al volumen de Kodi

#### Scenario: Silenciar y restaurar

- **WHEN** el usuario silencia el reproductor local y luego lo reactiva
- **THEN** el audio del navegador se silencia y al reactivar vuelve al volumen anterior
- **AND** el volumen de Kodi no cambia

### Requirement: Integración con los controles del sistema

El sistema SHALL publicar los metadatos de la pista actual (título, artista, álbum y carátula si está disponible) y SHALL responder a las acciones de reproducción del sistema operativo (play, pausa, anterior, siguiente) a través de la MediaSession del navegador cuando esté disponible.

#### Scenario: Metadatos en los controles del SO

- **WHEN** hay una pista sonando en el reproductor local
- **THEN** los controles multimedia del sistema muestran su título, artista y álbum

### Requirement: Manejo de formatos no reproducibles

Dado que la biblioteca usa varios formatos de audio y el navegador no decodifica todos, el sistema SHALL detectar cuando una pista no puede reproducirse en el navegador y SHALL comunicarlo con claridad en lugar de fallar en silencio, saltando a la siguiente pista de la cola si la hay. El sistema NO SHALL transcodificar.

#### Scenario: Pista en un formato no soportado

- **WHEN** la pista actual está en un formato que el navegador no puede reproducir
- **THEN** el sistema marca esa pista como no reproducible e informa al usuario
- **AND** si hay una siguiente en la cola, salta a ella

### Requirement: Solo lectura sobre la biblioteca

El reproductor local SHALL limitarse a leer la biblioteca y a resolver URLs de streaming; NO SHALL modificar la biblioteca de Kodi ni su estado de reproducción.

#### Scenario: No se altera Kodi

- **WHEN** el usuario usa el reproductor local
- **THEN** no se emite ninguna operación que cambie la biblioteca ni la reproducción de Kodi
