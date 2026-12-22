// ==========================================================================
// DOMAIN RULES - Assistant Limits
// ==========================================================================
// Valores del turno del asistente, afinados con `qwen3:8b` contra un Ollama y un
// Kodi reales (tarea 7.3 de `add-assistant-chat`; ver `design.md`).
// ==========================================================================

/** Modelo que se propone por defecto. */
export const DEFAULT_MODEL = 'qwen3:8b';

/**
 * Rondas de tools que se permiten en un mismo turno. Evita que un modelo que no
 * termina de contestar pida tools indefinidamente.
 */
export const MAX_TOOL_ROUNDS = 8;

/**
 * Caracteres máximos del resultado de una tool que se entrega al modelo. El
 * contexto de un modelo de 8B es pequeño y un listado de 50 canciones lo llena:
 * con 6000 y cuatro listados en una misma ronda el prompt llegó a 7536 de 8192
 * tokens y el modelo perdió el hilo; con 3000 quedó en 5933 y contestó bien.
 */
export const MAX_RESULT_CHARS = 3000;

/**
 * Ventana de contexto que se pide a Ollama. Se fija explícitamente porque su
 * valor por defecto depende de la memoria gráfica (4k, 32k o 256k): con 4k, las
 * descripciones de las tools y el historial se recortan en silencio y el modelo
 * deja de llamar a tools sin dar ningún error.
 *
 * Medido en QA de `add-openai-compatible-provider` con `qwen3:8b` (GPU de 8 GB):
 * con 5 grupos de tools el prompt base son ~3960 tokens, así que 4096 no vale y
 * 8192 sí. Más contexto cuesta memoria: a partir de 6144 el modelo empieza a pasar
 * a CPU y responde más lento. Ver «Contexto del modelo del asistente» en
 * `mcp/README.md`.
 */
export const CONTEXT_LENGTH = 8192;

/**
 * Tokens máximos que genera el modelo en una sola respuesta (razonamiento
 * incluido). Sin tope, un modelo que razona sin parar llegó a generar más de 3700
 * tokens en una ronda sin llamar a ninguna tool ni contestar, y consumió la
 * ventana de contexto. Las respuestas normales miden unos cientos de tokens.
 */
export const MAX_RESPONSE_TOKENS = 2048;

/**
 * Temperatura que se pide a Ollama. Baja para que la elección de tool y sus
 * argumentos sean predecibles; el defecto de `qwen3:8b` es bastante más alto.
 */
export const TEMPERATURE = 0.2;
