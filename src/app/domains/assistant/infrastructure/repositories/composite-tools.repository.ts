// ==========================================================================
// INFRASTRUCTURE - Composite Tools Repository
// ==========================================================================
// Las tools nativas y, si hay URL y token, las del servidor MCP que no existan
// de forma nativa. Un MCP que no responde no deja al asistente sin tools: se
// sigue con las nativas y queda un aviso para el usuario.
// ==========================================================================

import { Injectable, inject } from '@angular/core';

import { AssistantError } from '../../domain/entities/assistant-error.entity';
import { ToolInfo } from '../../domain/entities/tool-info.entity';
import { ToolExecution } from '../../domain/entities/tool-result.entity';
import { ToolsRepository } from '../../domain/repositories/tools.repository';
import { MCP_SETTINGS } from '../assistant-connection.tokens';
import { McpToolsRepository } from './mcp-tools.repository';
import { NativeToolsRepository } from './native-tools.repository';

@Injectable()
export class CompositeToolsRepository extends ToolsRepository {
  private readonly native = inject(NativeToolsRepository);
  private readonly mcp = inject(McpToolsRepository);
  private readonly mcpSettings = inject(MCP_SETTINGS);

  /** Tools que el MCP aportó en el último listado. */
  private mcpNames = new Set<string>();
  private warning: AssistantError | null = null;

  async listTools(): Promise<ToolInfo[]> {
    const tools = await this.native.listTools();
    this.mcpNames = new Set();
    this.warning = null;

    const { url, token } = this.mcpSettings();
    if (!url.trim() || !token.trim()) {
      return tools;
    }

    try {
      const extra = (await this.mcp.listTools()).filter(tool => !this.native.has(tool.name));
      this.mcpNames = new Set(extra.map(tool => tool.name));
      return [...tools, ...extra];
    } catch (error) {
      if (!(error instanceof AssistantError)) {
        throw error;
      }
      this.warning = error;
      return tools;
    }
  }

  async callTool(
    name: string,
    args: Readonly<Record<string, unknown>>,
    signal?: AbortSignal
  ): Promise<ToolExecution> {
    // Lo que no aportó el MCP no se le pide: sin él, el intento cortaría el turno.
    return this.mcpNames.has(name)
      ? this.mcp.callTool(name, args, signal)
      : this.native.callTool(name, args, signal);
  }

  override takeWarning(): AssistantError | null {
    const warning = this.warning;
    this.warning = null;
    return warning;
  }

  close(): Promise<void> {
    return this.mcp.close();
  }
}
