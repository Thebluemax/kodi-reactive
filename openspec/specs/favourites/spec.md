# favourites Specification

## Purpose

Permite ver y gestionar desde Kodi Reactive los favoritos multimedia guardados en Kodi.

## Requirements

### Requirement: Estado de favorito visible
El sistema SHALL mostrar en el detalle de película, en cada episodio y en cada pista de álbum si el archivo es favorito, comparando por ruta de archivo, con una única consulta de la lista para todos los elementos. Sin ruta de archivo MUST NOT ofrecer la acción.

#### Scenario: Elemento ya favorito
- **WHEN** se abre el detalle de una película cuya ruta figura en los favoritos de Kodi
- **THEN** el botón aparece en estado marcado

#### Scenario: Lista de elementos
- **WHEN** se abre un álbum con varias pistas
- **THEN** el estado de todas se resuelve sin una petición por pista

#### Scenario: Sin ruta
- **WHEN** Kodi no devuelve la ruta del elemento
- **THEN** no se ofrece marcarlo

### Requirement: Marcar y desmarcar
El sistema SHALL permitir marcar y desmarcar un elemento. Antes de actuar MUST consultar el estado actual en Kodi, MUST NOT enviar la orden si Kodi ya está en el estado pedido, y MUST verificar después el resultado.

#### Scenario: Marcar
- **WHEN** el usuario marca un elemento que no es favorito
- **THEN** aparece en los favoritos de Kodi y el botón pasa a marcado

#### Scenario: Desmarcar
- **WHEN** el usuario desmarca un favorito
- **THEN** desaparece de los favoritos de Kodi y el botón pasa a desmarcado

#### Scenario: Estado cambiado desde otro cliente
- **WHEN** el usuario marca un elemento que entretanto ya se marcó desde Kodi
- **THEN** sigue siendo favorito y la interfaz lo muestra marcado

#### Scenario: Pulsaciones repetidas
- **WHEN** el usuario pulsa de nuevo mientras la operación sigue en curso
- **THEN** no se envía una segunda orden para ese elemento

#### Scenario: Fallo
- **WHEN** Kodi rechaza la orden o la verificación no coincide
- **THEN** se notifica el error y el botón refleja el estado real conocido

### Requirement: Favorito de la canción en reproducción
El sistema SHALL ofrecer en la barra de reproducción un botón para marcar y desmarcar la canción que está sonando. MUST NOT ofrecerlo si no suena nada o si no es una canción.

#### Scenario: Sonando una canción
- **WHEN** suena una canción
- **THEN** la barra muestra el botón con su estado actual

#### Scenario: Cambio de canción
- **WHEN** empieza otra canción
- **THEN** el botón refleja el estado de la nueva

#### Scenario: Sin canción
- **WHEN** no suena nada o suena un vídeo
- **THEN** la barra no muestra el botón

### Requirement: Sección de favoritos
El sistema SHALL ofrecer una sección que liste los favoritos de tipo `media`, con reproducir y quitar en cada uno.

#### Scenario: Listado
- **WHEN** el usuario entra en la sección
- **THEN** ve los favoritos `media` actuales de Kodi y ningún otro tipo

#### Scenario: Sin favoritos
- **WHEN** no hay favoritos `media`
- **THEN** se muestra un estado vacío

#### Scenario: Error de carga
- **WHEN** no se puede consultar Kodi
- **THEN** se muestra el error, distinto del estado vacío

#### Scenario: Reproducir
- **WHEN** el usuario reproduce un favorito
- **THEN** Kodi reproduce ese archivo

#### Scenario: Quitar
- **WHEN** el usuario quita un favorito
- **THEN** desaparece de la lista y de Kodi
