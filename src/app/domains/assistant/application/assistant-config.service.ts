// ==========================================================================
// APPLICATION - Assistant Config Service
// ==========================================================================
// Persiste lo que el usuario aporta: proveedor del modelo (Ollama u
// OpenAI-compatible), sus URL, API key y modelo, URL y token del servidor MCP y
// grupos de tools activos. Mismo patrón que
// `ListenBrainzConfigService`: valor en localStorage, expuesto como signal.
//
// No hay URL de Ollama por defecto: el navegador puede estar en un dispositivo
// distinto al que ejecuta Ollama, y asumir `localhost` hablaría con otro equipo
// o con ninguno. Sin la URL del proveedor activo, la del MCP o el token, el
// asistente está «sin configurar» y no intenta conectar. La API key del servidor
// OpenAI-compatible es opcional: muchos servidores locales no la piden.
// ==========================================================================

import { Injectable, computed, signal } from '@angular/core';

import { DEFAULT_MODEL } from '../domain/rules/assistant-limits';
import { DEFAULT_PROVIDER, LlmProvider, defaultModelFor, isLlmProvider } from '../domain/rules/llm-provider';
import { DEFAULT_ACTIVE_GROUPS, TOOL_GROUPS, ToolGroupId } from '../domain/rules/tool-groups';

const OLLAMA_URL_KEY = 'assistant-ollama-url';
const MODEL_KEY = 'assistant-model';
const MCP_URL_KEY = 'assistant-mcp-url';
const MCP_TOKEN_KEY = 'assistant-mcp-token';
const GROUPS_KEY = 'assistant-active-groups';
const PROVIDER_KEY = 'assistant-provider';
const OPENAI_URL_KEY = 'assistant-openai-url';
const OPENAI_KEY_KEY = 'assistant-openai-key';
const OPENAI_MODEL_KEY = 'assistant-openai-model';

/** Lo que falta por configurar. */
export type MissingSetting = 'ollama-url' | 'openai-url' | 'mcp-url' | 'mcp-token';

@Injectable({ providedIn: 'root' })
export class AssistantConfigService {
  readonly provider = signal<LlmProvider>(this.loadProvider());
  readonly ollamaUrl = signal<string>(this.load(OLLAMA_URL_KEY));
  readonly openAiUrl = signal<string>(this.load(OPENAI_URL_KEY));
  readonly openAiKey = signal<string>(this.load(OPENAI_KEY_KEY));
  /** Un modelo recordado por proveedor: el nombre de uno no vale para el otro. */
  private readonly ollamaModel = signal<string>(this.load(MODEL_KEY) || DEFAULT_MODEL);
  private readonly openAiModel = signal<string>(this.load(OPENAI_MODEL_KEY));
  /** El modelo del proveedor activo; vacío si es OpenAI-compatible y aún no se eligió. */
  readonly model = computed(() =>
    this.provider() === 'ollama' ? this.ollamaModel() : this.openAiModel()
  );
  readonly mcpUrl = signal<string>(this.load(MCP_URL_KEY));
  readonly mcpToken = signal<string>(this.load(MCP_TOKEN_KEY));
  readonly activeGroups = signal<readonly ToolGroupId[]>(this.loadGroups());

  /** Ajustes que consumen los repositorios; se leen en cada operación. */
  readonly ollamaSettings = computed(() => ({ url: this.ollamaUrl() }));
  readonly openAiSettings = computed(() => ({ url: this.openAiUrl(), apiKey: this.openAiKey() }));
  readonly mcpSettings = computed(() => ({ url: this.mcpUrl(), token: this.mcpToken() }));

  /** Qué falta, en el orden en que conviene pedirlo. */
  readonly missing = computed<readonly MissingSetting[]>(() => {
    const missing: MissingSetting[] = [];
    if (this.provider() === 'ollama' && !this.ollamaUrl()) {
      missing.push('ollama-url');
    }
    if (this.provider() === 'openai-compatible' && !this.openAiUrl()) {
      missing.push('openai-url');
    }
    if (!this.mcpUrl()) {
      missing.push('mcp-url');
    }
    if (!this.mcpToken()) {
      missing.push('mcp-token');
    }
    return missing;
  });

  readonly configured = computed(() => this.missing().length === 0);

  setOllamaUrl(url: string): void {
    this.store(this.ollamaUrl, OLLAMA_URL_KEY, url);
  }

  setProvider(provider: LlmProvider): void {
    this.provider.set(provider);
    localStorage.setItem(PROVIDER_KEY, provider);
  }

  setOpenAiUrl(url: string): void {
    this.store(this.openAiUrl, OPENAI_URL_KEY, url);
  }

  setOpenAiKey(key: string): void {
    this.store(this.openAiKey, OPENAI_KEY_KEY, key);
  }

  /** Fija el modelo del proveedor activo; vacío vuelve a su valor por defecto. */
  setModel(model: string): void {
    const provider = this.provider();
    const target = provider === 'ollama' ? this.ollamaModel : this.openAiModel;
    const key = provider === 'ollama' ? MODEL_KEY : OPENAI_MODEL_KEY;
    const trimmed = model.trim();
    if (!trimmed) {
      target.set(defaultModelFor(provider));
      localStorage.removeItem(key);
      return;
    }
    this.store(target, key, trimmed);
  }

  setMcpUrl(url: string): void {
    this.store(this.mcpUrl, MCP_URL_KEY, url);
  }

  setMcpToken(token: string): void {
    this.store(this.mcpToken, MCP_TOKEN_KEY, token);
  }

  setActiveGroups(groups: readonly ToolGroupId[]): void {
    // Se conserva el orden de `TOOL_GROUPS` y se descartan ids desconocidos.
    const known = TOOL_GROUPS.map(group => group.id).filter(id => groups.includes(id));
    this.activeGroups.set(known);
    localStorage.setItem(GROUPS_KEY, JSON.stringify(known));
  }

  toggleGroup(id: ToolGroupId): void {
    const current = this.activeGroups();
    this.setActiveGroups(
      current.includes(id) ? current.filter(group => group !== id) : [...current, id]
    );
  }

  // ── Privado ──────────────────────────────────────────────────────────────

  private store(target: { set(value: string): void }, key: string, value: string): void {
    const trimmed = value.trim();
    target.set(trimmed);
    if (trimmed) {
      localStorage.setItem(key, trimmed);
    } else {
      localStorage.removeItem(key);
    }
  }

  private load(key: string): string {
    return (localStorage.getItem(key) ?? '').trim();
  }

  private loadProvider(): LlmProvider {
    const stored = localStorage.getItem(PROVIDER_KEY);
    return isLlmProvider(stored) ? stored : DEFAULT_PROVIDER;
  }

  private loadGroups(): readonly ToolGroupId[] {
    const raw = localStorage.getItem(GROUPS_KEY);
    if (raw === null) {
      return DEFAULT_ACTIVE_GROUPS;
    }
    try {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const known = TOOL_GROUPS.map(group => group.id);
        return known.filter(id => parsed.includes(id));
      }
    } catch {
      // Valor corrupto: se vuelve a los grupos por defecto.
    }
    return DEFAULT_ACTIVE_GROUPS;
  }
}
