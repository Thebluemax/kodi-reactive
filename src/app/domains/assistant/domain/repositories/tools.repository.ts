// ==========================================================================
// DOMAIN REPOSITORY - Tools (Interface/Contract)
// ==========================================================================
// Las tools que puede usar el modelo (nativas y del servidor MCP): listarlas y
// ejecutarlas. Un fallo DE LA TOOL no
// rechaza: vuelve como `ToolExecution` con `isError`, porque es un resultado más
// que se entrega al modelo. Rechaza con `AssistantError` solo si no se puede
// contactar con el servidor MCP o este rechaza el token.
// ==========================================================================

import { AssistantError } from '../entities/assistant-error.entity';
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
   * Fallo que no impidió listar pero conviene contar al usuario. Se entrega una
   * sola vez.
   */
  takeWarning(): AssistantError | null {
    return null;
  }

  /**
   * Libera la sesión con el servidor. El servidor MCP guarda las sesiones en
   * memoria sin caducidad, así que quien abre una debe cerrarla al terminar.
   * La siguiente operación vuelve a conectar.
   */
  abstract close(): Promise<void>;
}
