# Spec Delta

## MODIFIED Requirements

### Requirement: Carga bajo demanda

El sistema SHALL cargar el asistente y sus dependencias solo cuando el usuario lo abre, como sección o como columna lateral, de modo que no aumenten el tamaño de la carga inicial de la app.

#### Scenario: La app arranca sin el asistente

- **WHEN** el usuario abre la app y no abre el asistente
- **THEN** el código del asistente y del cliente MCP no se descarga

## ADDED Requirements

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
