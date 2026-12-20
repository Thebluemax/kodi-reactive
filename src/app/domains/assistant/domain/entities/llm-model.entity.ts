// ==========================================================================
// DOMAIN ENTITY - LLM Model
// ==========================================================================
// Un modelo instalado en el servidor de lenguaje, con las capacidades que
// declara (`tools`, `thinking`, `completion`...).
// ==========================================================================

export interface LlmModel {
  readonly name: string;
  readonly capabilities: readonly string[];
}

/** `true` si el modelo declara que sabe llamar a tools. */
export function supportsTools(model: LlmModel): boolean {
  return model.capabilities.includes('tools');
}

/**
 * `true` si el modelo declara razonamiento. Solo a esos se les pide que
 * razonen: a un modelo que no lo declara, la petición le sentaría mal.
 */
export function supportsThinking(model: LlmModel): boolean {
  return model.capabilities.includes('thinking');
}
