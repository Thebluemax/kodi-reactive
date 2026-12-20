// ==========================================================================
// DOMAIN ENTITY - Tool Call / Tool Result
// ==========================================================================
// Una petición del modelo de ejecutar una tool y lo que se le devuelve. El
// resultado puede venir de una ejecución real o de que la acción no se hiciera
// (el usuario la rechazó, o la tool no se le había ofrecido): en todos los casos
// el modelo recibe un resultado y la conversación continúa.
// ==========================================================================

import { limitResult } from '../rules/result-limit';

/** Petición del modelo de ejecutar una tool. */
export interface ToolCall {
  /**
   * Identificador propio de la app (el modelo no lo da): enlaza la llamada con
   * su resultado y con su confirmación pendiente.
   */
  readonly id: string;
  readonly name: string;
  readonly arguments: Readonly<Record<string, unknown>>;
}

/**
 * Cómo terminó una llamada:
 * - `ok`: se ejecutó y la tool respondió.
 * - `error`: se ejecutó y la tool devolvió un error.
 * - `rejected`: el usuario rechazó la acción; no se ejecutó.
 * - `unavailable`: el modelo pidió una tool que no se le había ofrecido; no se ejecutó.
 */
export type ToolOutcome = 'ok' | 'error' | 'rejected' | 'unavailable';

export interface ToolResult {
  readonly callId: string;
  readonly toolName: string;
  /** Texto que se entrega al modelo, ya acotado. */
  readonly content: string;
  readonly outcome: ToolOutcome;
  /** `true` si el contenido se recortó por tamaño. */
  readonly truncated: boolean;
}

/** Lo que devuelve el servidor MCP al ejecutar una tool, sin acotar. */
export interface ToolExecution {
  readonly content: string;
  readonly isError: boolean;
}

export class ToolResultFactory {
  /** Resultado de una ejecución real, acotado en tamaño. */
  static executed(call: ToolCall, execution: ToolExecution): ToolResult {
    const limited = limitResult(execution.content);
    return {
      callId: call.id,
      toolName: call.name,
      content: limited.content,
      outcome: execution.isError ? 'error' : 'ok',
      truncated: limited.truncated
    };
  }

  /** El usuario rechazó la acción. */
  static rejected(call: ToolCall): ToolResult {
    return {
      callId: call.id,
      toolName: call.name,
      content:
        'El usuario ha rechazado esta acción, así que no se ha ejecutado. ' +
        'No la repitas; dile qué habrías hecho o pregúntale cómo seguir.',
      outcome: 'rejected',
      truncated: false
    };
  }

  /** La tool pedida no estaba entre las que se ofrecieron al modelo. */
  static unavailable(call: ToolCall): ToolResult {
    return {
      callId: call.id,
      toolName: call.name,
      content:
        `La herramienta "${call.name}" no está disponible en esta conversación, ` +
        'así que no se ha ejecutado. Usa solo las herramientas que tienes disponibles.',
      outcome: 'unavailable',
      truncated: false
    };
  }
}
