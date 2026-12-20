// ==========================================================================
// DOMAIN RULES - Result Limit
// ==========================================================================
// Acota el resultado de una tool antes de entregárselo al modelo. Cuando recorta
// lo dice en el propio texto, para que el modelo sepa que lo que ve está
// incompleto y no lo trate como el resultado entero.
// ==========================================================================

import { MAX_RESULT_CHARS } from './assistant-limits';

/** Aviso que se añade al final de un resultado recortado. */
export const TRUNCATION_MARKER =
  '\n[…resultado recortado por tamaño: solo se muestra el principio]';

export interface LimitedResult {
  readonly content: string;
  readonly truncated: boolean;
  /** Longitud del texto original, antes de recortar. */
  readonly originalLength: number;
}

/**
 * Devuelve el texto tal cual si cabe, o recortado con el aviso. El resultado
 * recortado, aviso incluido, nunca supera `maxChars`.
 */
export function limitResult(
  text: string,
  maxChars: number = MAX_RESULT_CHARS
): LimitedResult {
  if (text.length <= maxChars) {
    return { content: text, truncated: false, originalLength: text.length };
  }

  const room = Math.max(0, maxChars - TRUNCATION_MARKER.length);
  const content =
    room > 0
      ? text.slice(0, room) + TRUNCATION_MARKER
      : text.slice(0, maxChars);

  return { content, truncated: true, originalLength: text.length };
}
