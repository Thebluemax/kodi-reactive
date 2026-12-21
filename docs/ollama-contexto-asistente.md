# Informe: contexto, razonamiento y límites del asistente con Ollama

QA de `add-openai-compatible-provider` (#309), 2026-12-21. Resumen y recomendaciones en la sección «Contexto del modelo del asistente (Ollama)» de [`mcp/README.md`](../mcp/README.md); aquí está el detalle de lo que se midió y cómo.

## Por qué se hizo

Al probar el chat por el proveedor OpenAI-compatible apuntando al `/v1` de Ollama, el asistente contestó en inglés y mal tras ejecutar una tool. El log de Ollama lo explicaba:

```
level=WARN msg="truncating input prompt" limit=2050 prompt=4157 keep=4 new=2050
```

La API de Chat Completions no permite pedir `num_ctx`, así que Ollama usó el contexto del servidor, **4096**. Con 5 grupos de tools activos el prompt ya pesaba 4157 tokens: Ollama descartó el principio (instrucciones y tools) sin avisar. Con el proveedor nativo no ocurre, porque la app envía `num_ctx: 8192` (`CONTEXT_LENGTH`).

Se midió cuánto contexto hace falta, qué cuesta en memoria y si conviene tocar otros límites.

## Entorno

| | |
|---|---|
| Modelo | `qwen3:8b` (capacidades: `completion`, `tools`, `thinking`) |
| Ollama | 0.40.16, servicio local |
| GPU | NVIDIA GeForce RTX 5060 Laptop, 8 GB |
| Servidor MCP | `mcp/` con las 53 tools, contra un Kodi real (biblioteca de ~14 000 canciones) |
| Prompt | `SYSTEM_PROMPT` real de la app y las tools de cada grupo, con los límites reales (`MAX_RESULT_CHARS` 3000, `MAX_RESPONSE_TOKENS` 2048) |

## Método

Un arnés en Node (no versionado) reproduce el bucle de la app contra la API nativa de Ollama (`/api/chat`):

1. Mensaje del sistema y del usuario, con las tools de los grupos elegidos.
2. Si el modelo pide una tool, se ejecuta **contra el servidor MCP real**, solo si es de lectura (`kodi_playback_status`, `kodi_list_artists`, `kodi_list_songs`). Cualquier otra (p. ej. `kodi_play_songs`) recibe «Acción no permitida en esta prueba», así que no se cambió nada en Kodi.
3. El resultado se recorta a 3000 caracteres, como hace la app, y se vuelve a llamar al modelo (hasta 6 rondas).

Dos tareas:

- **«suena»:** «¿Qué está sonando ahora en Kodi?». Una tool.
- **«lista»:** «Dime 5 canciones de Spinetta de mi biblioteca.». Receta de dos pasos: `kodi_list_artists` para sacar el `artistid` y `kodi_list_songs` con él.

Se da por buena una respuesta si llamó a la tool esperada, no está vacía ni en inglés o con caracteres CJK, no afirma no tener acceso, y en «lista» cita al menos 3 de las canciones devueltas. Se mide tiempo total, tokens máximos del prompt y memoria del modelo (`ollama ps`).

**Límites del estudio:** pocas repeticiones por celda y un modelo de 8B que varía mucho entre pasadas (una misma configuración tardó entre 38 y 141 s); una sola GPU; solo `qwen3:8b`. Los resultados son indicativos, no estadísticos. Además, Kodi dejó de reproducir a mitad de la tanda: desde ese momento «no está reproduciendo nada» es la respuesta correcta en «suena», y el criterio automático se corrigió a mano al analizar.

## 1. Coste en tokens de las tools

Tokens del prompt base (instrucciones + tools, sin conversación), medidos con `prompt_eval_count`:

| Grupo | Tools | Tokens |
|---|---:|---:|
| Solo instrucciones (sin tools) | 0 | 220 |
| Biblioteca | 9 | 1241 |
| ListenBrainz (lectura) | 10 | 1148 |
| Cola | 5 | 622 |
| ListenBrainz (escritura) | 5 | 617 |
| Mantenimiento | 4 | 446 |
| Reproducción | 8 | 426 |
| Mando | 9 | 368 |
| Favoritos de Kodi | 3 | 250 |

| Combinación | Prompt base |
|---|---:|
| Por defecto (reproducción + biblioteca + cola) | 2355 |
| + ListenBrainz (lectura) | 3426 |
| + ListenBrainz (lectura y escritura) | 3966 |
| Los 8 grupos | 4799 |

Una conversación con tools añade entre 1000 y 2500 tokens: resultados de hasta 3000 caracteres (~900 tokens cada uno), razonamiento y respuesta. Con 5 grupos el máximo observado fue un prompt de ~6600 tokens en la tarea «lista».

## 2. Contexto necesario

Resultado por contexto y número de grupos (`ok` = acertó en las dos tareas; razonamiento activado, tope de respuesta 2048):

| Contexto | 3 grupos | 5 grupos | 8 grupos |
|---|---|---|---|
| 4096 | ok | **falla en «lista»**: el prompt (3971) no deja sitio y el modelo acaba pidiendo una tool de ListenBrainz que no tiene que ver | **falla**: Ollama trunca a 2050 y el modelo dice que no tiene herramientas |
| 8192 | ok | ok | falla en «lista» (el modelo intentó reproducir en vez de listar; el prompt cabía) |
| 16384 | ok | ok | ok |
| 32768 | falla en «lista» (respuesta vacía tras 136 s: el razonamiento agotó los 2048 tokens) | ok | ok |

Los dos fallos de 8 grupos con 8192 y de 3 grupos con 32768 **no son de contexto** (el prompt cabía de sobra): son variación del modelo y del presupuesto de razonamiento. Solo 4096 es un fallo de contexto reproducible.

Tokens máximos del prompt observados por configuración: 3 grupos 2354–4137, 5 grupos 3965–6629, 8 grupos 2050 (truncado)–6215.

## 3. Coste en memoria

El contexto no es gratis. `ollama ps` con la misma carga mínima, variando `num_ctx`:

| `num_ctx` | Tamaño | Reparto CPU/GPU |
|---:|---:|---|
| 4096 | 5,6 GB | 100 % GPU |
| 6144 | 5,9 GB | 100 % GPU |
| 8192 | 6,6 GB | 11 % CPU / 89 % GPU |
| 12288 | 7,2 GB | 20 % / 80 % |
| 16384 | 7,8 GB | 27 % / 73 % |
| 32768 | 10 GB | 44 % / 56 % |

Con 8 GB de GPU (y ~0,9 GB ocupados por el escritorio) el modelo solo cabe entero hasta 6144 de contexto. Más allá, parte de las capas pasa a CPU y la generación se ralentiza: en las tandas con 16384 las respuestas de «lista» tardaron 80–140 s frente a 42–56 s con 8192.

> Corrección: en una primera lectura se dio el coste por despreciable porque la columna de memoria de GPU (`size_vram`) apenas cambiaba (5,3 → 5,6 GB). Era un artefacto: esa cifra solo cuenta lo que cabe en GPU, y el resto crecía en CPU.

### Cuantizar la caché KV

Con `OLLAMA_FLASH_ATTENTION=1` y `OLLAMA_KV_CACHE_TYPE=q8_0` (probado en una instancia aparte, sin tocar el servicio):

| `num_ctx` | Sin cuantizar | Con KV `q8_0` + flash attention |
|---:|---|---|
| 8192 | 6,6 GB, 11 % CPU | **5,6 GB, 100 % GPU** |
| 16384 | 7,8 GB, 27 % CPU | 6,7 GB, 20 % CPU |
| 32768 | 10 GB, 44 % CPU | 8,2 GB, 33 % CPU |

Con 8192 y `q8_0`, la tarea «lista» con 5 grupos acertó **3 de 3** (71, 47 y 38 s; prompt máximo 4773–5539). No se midió el efecto de la cuantización sobre la calidad más allá de esa tarea.

## 4. Razonamiento y tope de respuesta

Tarea «lista», 5 grupos, contexto 16384, 2 repeticiones por variante:

| Razonamiento | `num_predict` | Resultado | Tiempo |
|---|---:|---|---|
| activado | 1024 | NO (1.ª: sin tool, el razonamiento se agotó) · ok | 52 s · 79 s |
| activado | 2048 | ok · ok | 75 s · 123 s |
| activado | 4096 | ok · ok | 92 s · 69 s |
| desactivado | 1024 | ok · NO | 15 s · 10 s |
| desactivado | 2048 | NO · NO | 9 s · 10 s |
| desactivado | 4096 | NO · NO | 9 s · 9 s |

- **Sin razonamiento** es 5–10 veces más rápido, pero en 5 de 6 pruebas el modelo se saltó `kodi_list_artists` y llamó a `kodi_list_songs` sin `artistid` (no sigue la receta de dos pasos del `SYSTEM_PROMPT`), con lo que no obtuvo canciones.
- **Tope de 1024:** el razonamiento puede consumirlo entero y dejar el turno sin respuesta ni tool.
- **2048 y 4096:** equivalentes en acierto; 4096 no acorta nada.

## 5. Mitigación para `/v1`

Verificado: un modelo creado con

```
FROM qwen3:8b
PARAMETER num_ctx 16384
```

responde por `/v1/chat/completions` con **contexto 16384** (`ollama ps`). El modelo de prueba se borró después. La otra vía es `OLLAMA_CONTEXT_LENGTH` en el proceso de Ollama.

## Conclusiones

1. **Dejar `CONTEXT_LENGTH` en 8192.** Es el punto medio: vale hasta 5 grupos y apenas pasa nada a CPU. No se cambió ningún valor de la app.
2. **Con `/v1`, subir el contexto en Ollama** a 8192 como mínimo (`OLLAMA_CONTEXT_LENGTH` o un `Modelfile`). Con el valor por defecto de 4096, más allá de los 3 grupos por defecto falla.
3. **`OLLAMA_FLASH_ATTENTION=1` + `OLLAMA_KV_CACHE_TYPE=q8_0`** es lo que mejor funcionó en una GPU de 8 GB: 8192 cabe entero en GPU.
4. **16384 solo con los 8 grupos** o conversaciones largas, asumiendo más lentitud si el modelo deja de caber en GPU.
5. **Mantener el razonamiento activado** y el tope de respuesta en 2048.
6. **Cada grupo que no se necesite ahorra contexto:** biblioteca y ListenBrainz (lectura) son los más caros (~1200 tokens cada uno).

## Lo que no se probó

- Servidores distintos de Ollama (LM Studio, llama.cpp), cuyo contexto se configura de otra forma.
- Otros modelos o tamaños, ni GPU con más memoria.
- La calidad con KV `q8_0` en tareas más largas, y tareas de escritura (que piden confirmación).
- Cambiar los valores por defecto de la app (`CONTEXT_LENGTH`, `MAX_RESPONSE_TOKENS`): por ahora basta con documentarlo.
