// ==========================================================================
// kodi-reactive-mcp — Servidor MCP sobre HTTP (Streamable HTTP / SSE)
// ==========================================================================
// Expone el McpServer por red usando el transporte Streamable HTTP del SDK
// (el sucesor del SSE clásico: responde por streaming SSE y recibe mensajes
// por POST). El endpoint queda protegido por un token y, por defecto, solo
// escucha en loopback.
// ==========================================================================

import { randomUUID, timingSafeEqual } from 'node:crypto';
import type { Server } from 'node:http';
import type { Request, RequestHandler, Response } from 'express';

import { createMcpExpressApp } from '@modelcontextprotocol/sdk/server/express.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js';

import type { Config } from './config.js';
import { corsMiddleware } from './cors.js';
import { KodiClient } from './kodi-client.js';
import { registerPlaybackTools } from './tools/playback.js';
import { registerLibraryReadTools } from './tools/library-read.js';
import { registerQueueTools } from './tools/queue.js';
import { registerRemoteTools } from './tools/remote.js';
import { registerFavouritesTools } from './tools/favourites.js';
import { registerMaintenanceTools } from './tools/maintenance.js';
import { ListenBrainzClient } from './listenbrainz-client.js';
import { registerStatsTools } from './tools/listenbrainz/stats.js';
import { registerPlaylistTools } from './tools/listenbrainz/playlists.js';
import { registerFeedbackTools } from './tools/listenbrainz/feedback.js';

/** Ruta del endpoint MCP. */
export const MCP_ROUTE = '/mcp';
/** Longitud mínima recomendada del token del endpoint. */
export const MIN_TOKEN_LENGTH = 16;

/** Extrae el token de una cabecera `Authorization: Bearer <token>`. */
export function extractBearer(header?: string): string | undefined {
  if (!header) {
    return undefined;
  }
  // El esquema de autorización es case-insensitive (RFC 7235): aceptar
  // "Bearer", "bearer", etc., para no dar 401 a un cliente que lo normalice.
  const match = /^Bearer (.+)$/i.exec(header.trim());
  return match ? match[1] : undefined;
}

/**
 * Compara dos tokens en tiempo constante, para no filtrar por el tiempo de
 * respuesta cuántos caracteres del token son correctos.
 */
export function tokensMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) {
    // timingSafeEqual exige igual longitud; una comparación ficticia mantiene
    // el coste estable antes de devolver el fallo.
    timingSafeEqual(b, b);
    return false;
  }
  return timingSafeEqual(a, b);
}

/** Avisa (sin abortar) si el token es más corto de lo recomendado. */
export function warnIfWeakToken(
  token: string,
  warn: (message: string) => void = console.warn
): void {
  if (token.length < MIN_TOKEN_LENGTH) {
    warn(
      `Advertencia: MCP_TOKEN tiene ${token.length} caracteres; ` +
        `se recomiendan al menos ${MIN_TOKEN_LENGTH}.`
    );
  }
}

/** Middleware que exige el token en cada petición al endpoint MCP. */
function requireToken(token: string): RequestHandler {
  return (req: Request, res: Response, next) => {
    const provided = extractBearer(req.headers['authorization']);
    if (provided === undefined || !tokensMatch(provided, token)) {
      res.status(401).json({
        jsonrpc: '2.0',
        error: {
          code: -32001,
          message: 'No autorizado: token del endpoint MCP ausente o inválido'
        },
        id: null
      });
      return;
    }
    next();
  };
}

/**
 * Crea un McpServer con una única tool diagnóstica (`kodi_ping`). Las tools de
 * dominio —reproducción, biblioteca, cola, mando, mantenimiento— se registran
 * en issues posteriores (grupos 4-8). `kodi_ping` no consulta a Kodi: solo
 * confirma que el servidor responde, y asegura que `tools/list` tiene algo que
 * devolver desde el primer momento.
 */
export function createMcpServer(
  config: Config,
  // Un único cliente de ListenBrainz por proceso: su limitador de 1 petición
  // por segundo solo protege el límite de la API si lo comparten todas las
  // sesiones (el servidor crea un McpServer por sesión).
  listenBrainz: ListenBrainzClient = new ListenBrainzClient(config.listenBrainz)
): McpServer {
  const server = new McpServer({
    name: 'kodi-reactive-mcp',
    version: '0.1.0'
  });

  server.registerTool(
    'kodi_ping',
    {
      description:
        'Comprueba que el servidor MCP responde. No consulta a Kodi.'
    },
    async () => ({
      content: [{ type: 'text', text: 'kodi-reactive-mcp OK' }]
    })
  );

  const kodi = new KodiClient(config.kodi);
  registerPlaybackTools(server, kodi);
  registerLibraryReadTools(server, kodi);
  registerQueueTools(server, kodi);
  registerRemoteTools(server, kodi);
  registerFavouritesTools(server, kodi);
  registerMaintenanceTools(server, kodi);

  // ListenBrainz: lecturas siempre disponibles; las escrituras fallan nombrando
  // LISTENBRAINZ_TOKEN si no está configurado.
  const lbUser = config.listenBrainz.user;
  registerStatsTools(server, listenBrainz, lbUser);
  registerPlaylistTools(server, listenBrainz, lbUser);
  registerFeedbackTools(server, listenBrainz, lbUser);

  return server;
}

export interface RunningServer {
  /** Servidor HTTP de Node ya escuchando. */
  readonly httpServer: Server;
  /** URL completa del endpoint MCP (con el puerto real asignado). */
  readonly url: string;
  /** Cierra el servidor y libera el puerto. */
  close(): Promise<void>;
}

/**
 * Arranca el servidor MCP: express + transporte Streamable HTTP, con sesiones
 * por id y el endpoint protegido por token. Bind a `config.server.host`
 * (loopback por defecto).
 */
export function startServer(config: Config): Promise<RunningServer> {
  const app = createMcpExpressApp({ host: config.server.host });

  // CORS solo si el operador listó orígenes. Antes de las rutas, y por tanto de
  // la autenticación: el preflight no lleva token y un 401 debe llevar CORS.
  const corsOrigins = config.server.corsOrigins ?? [];
  if (corsOrigins.length > 0) {
    app.use(MCP_ROUTE, corsMiddleware(corsOrigins));
  }
  const auth = requireToken(config.server.token);
  const listenBrainz = new ListenBrainzClient(config.listenBrainz);

  // Una sesión = un transporte + su McpServer, indexados por id de sesión.
  const transports = new Map<string, StreamableHTTPServerTransport>();

  app.post(MCP_ROUTE, auth, async (req: Request, res: Response) => {
    const sessionId = req.headers['mcp-session-id'] as string | undefined;
    let transport = sessionId ? transports.get(sessionId) : undefined;

    if (!transport) {
      if (!isInitializeRequest(req.body)) {
        res.status(400).json({
          jsonrpc: '2.0',
          error: {
            code: -32000,
            message: 'Falta una sesión MCP válida (envía primero initialize)'
          },
          id: null
        });
        return;
      }

      transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => randomUUID(),
        onsessioninitialized: id => {
          transports.set(id, transport!);
        }
      });
      transport.onclose = () => {
        if (transport!.sessionId) {
          transports.delete(transport!.sessionId);
        }
      };

      const server = createMcpServer(config, listenBrainz);
      await server.connect(transport);
    }

    await transport.handleRequest(req, res, req.body);
  });

  // GET: flujo SSE servidor->cliente. DELETE: cierre explícito de la sesión.
  const bySession: RequestHandler = async (req, res) => {
    const sessionId = req.headers['mcp-session-id'] as string | undefined;
    const transport = sessionId ? transports.get(sessionId) : undefined;
    if (!transport) {
      res.status(400).send('Falta una sesión MCP válida');
      return;
    }
    await transport.handleRequest(req, res);
  };
  app.get(MCP_ROUTE, auth, bySession);
  app.delete(MCP_ROUTE, auth, bySession);

  return new Promise<RunningServer>((resolve, reject) => {
    const httpServer = app.listen(config.server.port, config.server.host);

    httpServer.once('error', reject);
    httpServer.once('listening', () => {
      const address = httpServer.address();
      const port =
        typeof address === 'object' && address ? address.port : config.server.port;

      resolve({
        httpServer,
        url: `http://${config.server.host}:${port}${MCP_ROUTE}`,
        close: () =>
          new Promise<void>((res, rej) => {
            for (const transport of transports.values()) {
              void transport.close();
            }
            transports.clear();
            httpServer.close(err => (err ? rej(err) : res()));
          })
      });
    });
  });
}
