# Design

## Context

Los providers del asistente viven en `assistant.routes.ts`: la facade solo existe bajo esa ruta. `AssistantPageComponent` llama a `facade.close()` al destruirse, lo que cancela el turno. `layout/app-shell` oculta la barra de reproducción en `/assistant`. `index.ts` del dominio no puede reexportar nada que arrastre los SDK.

## Goals / Non-Goals

**Goals:**

- Una sola conversación, compartida por la columna y la página.
- Carga inicial sin cambios.

**Non-Goals:**

- Redimensionar la columna, recordarla abierta, persistir la conversación.

## Decisions

- **Un único inyector para el asistente.** Un anfitrión perezoso en `assistant/presentation` crea una vez un `EnvironmentInjector` con los providers actuales y pinta la página dentro. Lo usan la ruta y la columna. Alternativa descartada: providers en el componente de la columna, que daría dos conversaciones distintas.
- **La columna se monta con `@defer` al abrirla por primera vez y después se oculta**, no se destruye: así no se cancela el turno.
- **La página deja de llamar a `facade.close()` al destruirse**, que hoy cancela el turno. Afecta también a pantalla estrecha: salir del asistente ya no interrumpe la respuesta.
- **Estado abierto/cerrado en un servicio de `shared/`**, sin persistir: recordarlo descargaría el asistente al arrancar.
- **Corte en 1200 px**: 380 px de columna dejan al contenido unos 820. El corte móvil de la app (768) dejaría las listas demasiado estrechas.
- **La barra de reproducción sigue a todo el ancho** y la columna termina por encima. Para ello sale de `ion-content`, cuyo `contain` la encogía con la columna.
- **`/assistant` en ancha se resuelve con `canMatch`** en `layout/`, antes de descargar la página.
- **En pantalla ancha, `/assistant` abre la columna y redirige** a la sección por defecto.

## Risks / Trade-offs

- [Sin `close()` al salir, la sesión MCP queda abierta mientras viva la app] → es una sola sesión; el turno se interrumpe solo con el botón de parar o al empezar conversación nueva.
- [Los cajones laterales se montan en `document.body`] → comprobar que se superponen bien a la columna.
- [Listas y rejillas calculadas sobre el ancho de ventana] → revisar música, vídeo y ajustes con la columna abierta.
