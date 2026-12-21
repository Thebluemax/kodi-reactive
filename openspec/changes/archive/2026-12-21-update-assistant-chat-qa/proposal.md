# Proposal

## Why

La revisión manual de `add-assistant-chat` (#294) con `qwen3:8b`, un Ollama y un Kodi reales destapó tres comportamientos que el spec no recogía y que el código ya implementa (#305):

- En una conversación larga con varios grupos activos el prompt superó la ventana de contexto y Ollama descartó el principio —instrucciones y tools—, de modo que el modelo dejó de ver las tools sin dar ningún error. Causa: se reenviaba el razonamiento de todos los turnos anteriores.
- Una ronda del modelo llegó a generar más de 3700 tokens sin llamar a ninguna tool ni responder.
- Las respuestas llevan formato en línea (negrita, cursiva, código) y la burbuja mostraba los asteriscos.

## What Changes

- Nuevo requisito **«Contexto del modelo protegido»**: el razonamiento de turnos anteriores no se reenvía al modelo, y cada respuesta tiene un tope de tokens generados.
- Nuevo requisito **«Formato en línea de las respuestas»**: la respuesta pinta negrita, cursiva y código sin mostrar los marcadores y sin interpretar HTML.

No cambia ningún requisito existente ni hay cambios de código: el comportamiento ya está mergeado en #305.

## Capabilities

### Modified Capabilities

- `assistant-chat`: se añaden dos requisitos.

## Impact

Solo documentación (`openspec/`). Los valores concretos (3000 caracteres por resultado, `num_ctx` 8192, `num_predict` 2048, 8 rondas) quedan en `design.md` del cambio archivado `add-assistant-chat`.
