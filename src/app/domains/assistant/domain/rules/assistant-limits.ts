// ==========================================================================
// DOMAIN RULES - Assistant Limits
// ==========================================================================
// Valores de partida del turno del asistente. Son una primera estimación que se
// afina con el QA contra un Ollama real (tarea 7.3 de `add-assistant-chat`).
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
 * contexto de un modelo de 8B es pequeño y un listado de 50 canciones lo llena.
 */
export const MAX_RESULT_CHARS = 6000;

/**
 * Ventana de contexto que se pide a Ollama. Se fija explícitamente porque su
 * valor por defecto depende de la memoria gráfica (4k, 32k o 256k): con 4k, las
 * descripciones de las tools y el historial se recortan en silencio y el modelo
 * deja de llamar a tools sin dar ningún error.
 */
export const CONTEXT_LENGTH = 8192;
