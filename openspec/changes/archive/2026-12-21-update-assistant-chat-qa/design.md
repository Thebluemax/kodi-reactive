## Context

Los dos requisitos documentan lo que ya hace el código tras #305; no hay diseño nuevo que decidir, solo recoger por qué.

## Decisions

- **El razonamiento solo se reenvía dentro del turno en curso** (lo posterior al último mensaje del usuario). Dentro del turno el modelo lo necesita para seguir su hilo al encadenar tools; de turnos anteriores no le sirve y, con un modelo que razona largo, llenaba la ventana hasta que Ollama descartaba el principio del prompt (instrucciones y tools) sin avisar. Se sigue mostrando en el chat.
- **Tope de tokens por respuesta** (`num_predict`, 2048) en vez de detectar bucles: es simple y acota el peor caso. Una respuesta cortada termina el turno con lo recibido, sin aviso específico.
- **Formato en línea con segmentos, no con HTML**: el parser devuelve segmentos y la plantilla usa `<strong>`, `<em>` y `<code>`. Así no hay `innerHTML` y el HTML de una respuesta no se ejecuta. Solo formato en línea; los saltos de línea y las listas ya se ven con `white-space: pre-wrap`.

## Risks / Trade-offs

- Un razonamiento legítimo de más de 2048 tokens se cortaría. No ocurrió en las cadenas probadas (unos cientos de tokens).
- Si una respuesta se corta por el tope, el usuario no recibe un aviso específico.
