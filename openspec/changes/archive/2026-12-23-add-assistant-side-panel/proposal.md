# Proposal

## Why

El asistente es una página propia: para usarlo hay que dejar la sección en la que se está, y la barra de reproducción se oculta. En pantalla ancha hay sitio para tenerlo al lado del contenido (#319).

## What Changes

- En pantalla ancha, el icono de chat abre y cierra una columna a la derecha del contenido, sin taparlo. No cambia de sección.
- La conversación y el turno en curso siguen al navegar y al cerrar la columna.
- La barra de reproducción queda visible, a todo el ancho, por debajo de la columna.
- En pantalla estrecha el asistente sigue siendo una página. Único cambio: salir de ella ya no interrumpe la respuesta en curso.
- El código del asistente se sigue cargando solo cuando el usuario lo abre.

Fuera de alcance: cambios en las tools o el modelo, guardar la conversación entre recargas, redimensionar la columna y recordar si estaba abierta.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `assistant-chat`: el asistente puede abrirse como columna lateral; la carga bajo demanda se aplica también a ella.

## Impact

- `src/app/layout/`: columna, botón de chat y barra de reproducción.
- `src/app/domains/assistant/presentation/`: anfitrión compartido por la columna y la ruta.
- `src/app/shared/services/`: estado abierto/cerrado.
- Sin dependencias nuevas. Depende de #318.
