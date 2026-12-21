// ==========================================================================
// INFRASTRUCTURE - MCP Tools Repository
// ==========================================================================
// Cliente MCP del navegador. Mantiene UNA sesión con el servidor mientras la
// configuración no cambie:
// - Se conecta la primera vez que hace falta, y las llamadas simultáneas
//   comparten esa conexión.
// - Si el usuario cambia la URL o el token, cierra la sesión anterior y abre otra.
// - `close()` la libera de verdad (`terminateSession`): el servidor MCP guarda las
//   sesiones en memoria sin caducidad y un navegador que las abre y no las cierra
//   las acumularía.
//
// Un fallo DE LA TOOL, y también un argumento inválido (que el SDK rechaza como
// error de protocolo), vuelven como resultado con `isError`: son información para
// el modelo, que así puede corregirse y reintentar. Solo un fallo de conexión
// rechaza, y lo hace con un `AssistantError`.
// ==========================================================================

import { Injectable, OnDestroy, inject } from '@angular/core';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPError } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';
import { McpError } from '@modelcontextprotocol/sdk/types.js';

import { AssistantError } from '../../domain/entities/assistant-error.entity';
import { ToolInfo } from '../../domain/entities/tool-info.entity';
import { ToolExecution } from '../../domain/entities/tool-result.entity';
import { ToolsRepository } from '../../domain/repositories/tools.repository';
import {
  ASSISTANT_FETCH,
  MCP_SETTINGS,
  MCP_TRANSPORT_FACTORY,
  McpSettings
} from '../assistant-connection.tokens';
import { isHttpUrl } from '../assistant-url';
import { classifyMcpError, isAbortError } from '../errors/assistant-error-classifier';

interface Session {
  /** Identifica la configuración con la que se abrió: si cambia, la sesión ya no vale. */
  readonly key: string;
  readonly client: Client;
  readonly transport: Transport & { terminateSession?: () => Promise<void> };
}

/** Texto de un resultado MCP; lo que no es texto se sustituye por un aviso. */
function textOf(content: unknown): string {
  if (!Array.isArray(content)) {
    return '';
  }
  return content
    .map(part =>
      part?.type === 'text' && typeof part.text === 'string'
        ? part.text
        : `[contenido no textual: ${part?.type ?? 'desconocido'}]`
    )
    .join('\n');
}

/**
 * El SDK NO rechaza una cancelación con un `AbortError`, sino con un `McpError`
 * (código -32001: «AbortError: This operation was aborted»). Como un `McpError`
 * se entrega al modelo como resultado, cancelar acabaría convirtiéndose en un
 * resultado más y el bucle seguiría. Por eso la cancelación se detecta por la
 * señal del que llama y se normaliza a un `AbortError` de verdad.
 */
function abortError(): DOMException {
  return new DOMException('La llamada a la tool se canceló.', 'AbortError');
}

@Injectable()
export class McpToolsRepository extends ToolsRepository implements OnDestroy {
  private readonly settings = inject(MCP_SETTINGS);
  private readonly fetchFn = inject(ASSISTANT_FETCH);
  private readonly transportFactory = inject(MCP_TRANSPORT_FACTORY);

  private session: Session | null = null;
  private connecting: { key: string; promise: Promise<Session> } | null = null;

  ngOnDestroy(): void {
    void this.close();
  }

  async listTools(): Promise<ToolInfo[]> {
    const url = this.settings().url;
    try {
      return await this.withSession(async ({ client }) => {
        const tools: ToolInfo[] = [];
        let cursor: string | undefined;
        do {
          const page = await client.listTools(cursor ? { cursor } : undefined);
          for (const tool of page.tools) {
            tools.push({
              name: tool.name,
              description: tool.description ?? '',
              inputSchema: tool.inputSchema
            });
          }
          cursor = page.nextCursor;
        } while (cursor);
        return tools;
      });
    } catch (error) {
      throw error instanceof McpError ? classifyMcpError(error, url) : error;
    }
  }

  async callTool(
    name: string,
    args: Readonly<Record<string, unknown>>,
    signal?: AbortSignal
  ): Promise<ToolExecution> {
    try {
      return await this.withSession(async ({ client }) => {
        const result = await client.callTool({ name, arguments: { ...args } }, undefined, { signal });
        return { content: textOf(result.content), isError: result.isError === true };
      }, signal);
    } catch (error) {
      // Argumentos inválidos o tool inexistente: el SDK lo rechaza como error de
      // protocolo. Es un resultado para el modelo, no una conexión rota.
      if (error instanceof McpError) {
        return { content: error.message, isError: true };
      }
      throw error;
    }
  }

  async close(): Promise<void> {
    const session = this.session;
    this.session = null;
    this.connecting = null;
    if (session) {
      await this.dispose(session);
    }
  }

  // ── Privado ──────────────────────────────────────────────────────────────

  /**
   * Ejecuta `work` con la sesión vigente. Cancelar (la `signal` de quien llama)
   * no es un fallo y se relanza como `AbortError`. Un `McpError` también se
   * relanza (lo trata quien llama). El resto
   * son fallos de conexión: se descarta la sesión, para que la siguiente
   * operación reconecte, y se clasifican.
   */
  private async withSession<T>(
    work: (session: Session) => Promise<T>,
    signal?: AbortSignal
  ): Promise<T> {
    const url = this.settings().url;

    for (let attempt = 0; ; attempt++) {
      const session = await this.ensureSession();
      try {
        return await work(session);
      } catch (error) {
        if (signal?.aborted) {
          throw abortError();
        }
        if (isAbortError(error) || error instanceof McpError) {
          throw error;
        }
        await this.discard(session);

        // 404: el servidor ya no conoce la sesión (se reinició). Se reintenta UNA
        // vez con una nueva en lugar de pedirle al usuario que repita su mensaje.
        if (attempt === 0 && error instanceof StreamableHTTPError && error.code === 404) {
          continue;
        }
        throw classifyMcpError(error, url);
      }
    }
  }

  private ensureSession(): Promise<Session> {
    const settings = this.settings();
    const key = `${settings.url}\n${settings.token}`;

    if (this.session?.key === key) {
      return Promise.resolve(this.session);
    }
    if (this.connecting?.key === key) {
      return this.connecting.promise;
    }

    const promise = this.open(settings, key);
    this.connecting = { key, promise };
    // Una conexión fallida no debe quedar anotada como «en curso»: la siguiente
    // operación reintenta. Se limpia aquí, al resolverse, porque `open` puede
    // fallar antes de que esta asignación ocurra.
    promise.catch(() => {
      if (this.connecting?.promise === promise) {
        this.connecting = null;
      }
    });
    return promise;
  }

  private async open(settings: McpSettings, key: string): Promise<Session> {
    this.assertConfigured(settings);

    // La configuración cambió: la sesión anterior ya no sirve.
    const previous = this.session;
    this.session = null;
    if (previous) {
      await this.dispose(previous);
    }

    const client = new Client({ name: 'kodi-reactive-assistant', version: '1.0.0' });
    const transport = this.transportFactory(settings, this.fetchFn) as Session['transport'];

    try {
      await client.connect(transport);
    } catch (error) {
      await this.dispose({ key, client, transport });
      throw classifyMcpError(error, settings.url);
    }

    const session: Session = { key, client, transport };

    // Mientras se conectaba, la configuración cambió o se cerró el repositorio.
    if (this.connecting?.key !== key) {
      await this.dispose(session);
      throw new AssistantError('mcp-error', 'La conexión con el servidor MCP se cerró, o su configuración cambió, mientras se conectaba.');
    }

    this.session = session;
    this.connecting = null;
    return session;
  }

  private assertConfigured(settings: McpSettings): void {
    const fail = (message: string): never => {
      throw new AssistantError('mcp-error', message);
    };

    if (!settings.url.trim()) {
      fail('No hay URL del servidor MCP configurada.');
    }
    if (!isHttpUrl(settings.url.trim())) {
      fail(
        `La URL del servidor MCP no es válida: "${settings.url}". Debe empezar por ` +
          'http:// o https://, p. ej. http://192.168.1.10:3000/mcp.'
      );
    }
    if (!settings.token.trim()) {
      fail('No hay token del servidor MCP configurado.');
    }
  }

  private async discard(session: Session): Promise<void> {
    if (this.session === session) {
      this.session = null;
    }
    await this.dispose(session);
  }

  /** Cierra la sesión sin que un fallo al hacerlo importe: el servidor puede haber desaparecido ya. */
  private async dispose(session: Session): Promise<void> {
    try {
      await session.transport.terminateSession?.();
    } catch {
      // Mejor esfuerzo.
    }
    try {
      await session.client.close();
    } catch {
      // Mejor esfuerzo.
    }
  }
}
