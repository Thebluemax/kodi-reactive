// ==========================================================================
// DOMAIN RULES - LLM Provider
// ==========================================================================
// Quién sirve el modelo: Ollama o un servidor que hable la API de Chat
// Completions de OpenAI (LM Studio, llama.cpp, vLLM, LiteLLM, OpenRouter...).
// ==========================================================================

import { DEFAULT_MODEL } from './assistant-limits';

export type LlmProvider = 'ollama' | 'openai-compatible';

export const LLM_PROVIDERS: readonly LlmProvider[] = ['ollama', 'openai-compatible'];

/** Proveedor por defecto: el que ya usaban todas las instalaciones previas. */
export const DEFAULT_PROVIDER: LlmProvider = 'ollama';

/** `true` si el valor es un proveedor conocido. */
export function isLlmProvider(value: unknown): value is LlmProvider {
  return LLM_PROVIDERS.includes(value as LlmProvider);
}

/**
 * Modelo que se propone por defecto. Un servidor OpenAI-compatible no tiene
 * ninguno: cada uno sirve los suyos y el usuario elige de la lista.
 */
export function defaultModelFor(provider: LlmProvider): string {
  return provider === 'ollama' ? DEFAULT_MODEL : '';
}
