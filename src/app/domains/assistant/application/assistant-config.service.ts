// ==========================================================================
// APPLICATION - Assistant Config Service
// ==========================================================================
// Persiste lo que el usuario aporta: URL de Ollama, modelo, URL y token del
// servidor MCP y grupos de tools activos. Mismo patrón que
// `ListenBrainzConfigService`: valor en localStorage, expuesto como signal.
//
// No hay URL de Ollama por defecto: el navegador puede estar en un dispositivo
// distinto al que ejecuta Ollama, y asumir `localhost` hablaría con otro equipo
// o con ninguno. Sin la URL de Ollama, la del MCP o el token, el asistente está
// «sin configurar» y no intenta conectar.
// ==========================================================================

import { Injectable, computed, signal } from '@angular/core';

import { DEFAULT_MODEL } from '../domain/rules/assistant-limits';
import { DEFAULT_ACTIVE_GROUPS, TOOL_GROUPS, ToolGroupId } from '../domain/rules/tool-groups';

const OLLAMA_URL_KEY = 'assistant-ollama-url';
const MODEL_KEY = 'assistant-model';
const MCP_URL_KEY = 'assistant-mcp-url';
const MCP_TOKEN_KEY = 'assistant-mcp-token';
const GROUPS_KEY = 'assistant-active-groups';

/** Lo que falta por configurar. */
export type MissingSetting = 'ollama-url' | 'mcp-url' | 'mcp-token';

@Injectable({ providedIn: 'root' })
export class AssistantConfigService {
  readonly ollamaUrl = signal<string>(this.load(OLLAMA_URL_KEY));
  readonly model = signal<string>(this.load(MODEL_KEY) || DEFAULT_MODEL);
  readonly mcpUrl = signal<string>(this.load(MCP_URL_KEY));
  readonly mcpToken = signal<string>(this.load(MCP_TOKEN_KEY));
  readonly activeGroups = signal<readonly ToolGroupId[]>(this.loadGroups());

  /** Ajustes que consumen los repositorios; se leen en cada operación. */
  readonly ollamaSettings = computed(() => ({ url: this.ollamaUrl() }));
  readonly mcpSettings = computed(() => ({ url: this.mcpUrl(), token: this.mcpToken() }));

  /** Qué falta, en el orden en que conviene pedirlo. */
  readonly missing = computed<readonly MissingSetting[]>(() => {
    const missing: MissingSetting[] = [];
    if (!this.ollamaUrl()) {
      missing.push('ollama-url');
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

  setModel(model: string): void {
    const trimmed = model.trim();
    if (!trimmed) {
      this.model.set(DEFAULT_MODEL);
      localStorage.removeItem(MODEL_KEY);
      return;
    }
    this.store(this.model, MODEL_KEY, trimmed);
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
