// ==========================================================================
// DOMAIN REPOSITORY - Tools (Interface/Contract)
// ==========================================================================
// Las tools del servidor MCP: listarlas y ejecutarlas. Un fallo DE LA TOOL no
// rechaza: vuelve como `ToolExecution` con `isError`, porque es un resultado más
// que se entrega al modelo. Rechaza con `AssistantError` solo si no se puede
// contactar con el servidor o este rechaza el token.
// ==========================================================================

import { ToolInfo } from '../entities/tool-info.entity';
import { ToolExecution } from '../entities/tool-result.entity';

export abstract class ToolsRepository {
  abstract listTools(): Promise<ToolInfo[]>;

  /** Ejecuta una tool. Cancelar la `signal` aborta la llamada. */
  abstract callTool(
    name: string,
    args: Readonly<Record<string, unknown>>,
    signal?: AbortSignal
  ): Promise<ToolExecution>;

  /**
   * Libera la sesión con el servidor. El servidor MCP guarda las sesiones en
   * memoria sin caducidad, así que quien abre una debe cerrarla al terminar.
   * La siguiente operación vuelve a conectar.
   */
  abstract close(): Promise<void>;
}
