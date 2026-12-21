import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { StreamableHTTPError } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';
import { ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';

import { AssistantError } from '../../domain/entities/assistant-error.entity';
import {
  ASSISTANT_FETCH,
  MCP_SETTINGS,
  MCP_TRANSPORT_FACTORY,
  McpTransportFactory
} from '../assistant-connection.tokens';
import { McpToolsRepository } from './mcp-tools.repository';

const URL_MCP = 'http://mcp.test:3000/mcp';

// ── Servidor de pruebas y arnés ────────────────────────────────────────────

function defaultTools(server: McpServer): void {
  server.registerTool(
    'echo',
    { description: 'Repite el texto', inputSchema: { text: z.string() } },
    ({ text }) => ({ content: [{ type: 'text', text: `eco: ${text}` }] })
  );
  server.registerTool('boom', { description: 'Siempre falla' }, () => {
    throw new Error('kaboom');
  });
  server.registerTool(
    'double',
    { description: 'Dobla un número', inputSchema: { n: z.number() } },
    ({ n }) => ({ content: [{ type: 'text', text: String(n * 2) }] })
  );
  server.registerTool('image', { description: 'Devuelve una imagen' }, () => ({
    content: [{ type: 'image', data: 'AAAA', mimeType: 'image/png' }]
  }));
  server.registerTool('slow', { description: 'No termina nunca' }, () => new Promise(() => undefined));
}

interface Harness {
  repository: McpToolsRepository;
  settings: { url: string; token: string };
  /** Veces que se ha pedido un transporte (= intentos de conexión). */
  connects: () => number;
  /** Veces que el servidor ha visto cerrarse una sesión. */
  serverCloses: () => number;
}

interface HarnessOptions {
  build?: () => McpServer | Server;
  /** Permite estropear el transporte de una conexión concreta (1, 2…). */
  wrap?: (transport: InMemoryTransport, attempt: number) => Transport;
  settings?: Partial<Harness['settings']>;
}

function setup(options: HarnessOptions = {}): Harness {
  const settings = { url: URL_MCP, token: 'tok', ...options.settings };
  let connects = 0;
  let serverCloses = 0;

  const factory: McpTransportFactory = () => {
    connects++;
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const built =
      options.build?.() ??
      (() => {
        const server = new McpServer({ name: 'servidor-de-prueba', version: '0.0.0' });
        defaultTools(server);
        return server;
      })();
    const low = built instanceof McpServer ? built.server : built;
    low.onclose = () => {
      serverCloses++;
    };
    void built.connect(serverTransport);
    return options.wrap ? options.wrap(clientTransport, connects) : clientTransport;
  };

  TestBed.configureTestingModule({
    providers: [
      provideZonelessChangeDetection(),
      McpToolsRepository,
      { provide: MCP_SETTINGS, useValue: () => ({ ...settings }) },
      { provide: MCP_TRANSPORT_FACTORY, useValue: factory }
    ]
  });

  return {
    repository: TestBed.inject(McpToolsRepository),
    settings,
    connects: () => connects,
    serverCloses: () => serverCloses
  };
}

/** Deja que se resuelvan los cierres, que cruzan el transporte en memoria. */
const settle = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 10));

/** Hace que el envío de ESE mensaje falle una vez con `error`. */
function failOnce(transport: InMemoryTransport, method: string, error: Error): Transport {
  const send = transport.send.bind(transport);
  let failed = false;
  transport.send = async (message, options) => {
    if (!failed && (message as { method?: string }).method === method) {
      failed = true;
      throw error;
    }
    return send(message, options);
  };
  return transport;
}

// ── Listar y ejecutar ──────────────────────────────────────────────────────

describe('McpToolsRepository', () => {
  describe('listTools', () => {
    it('lista las tools con nombre, descripción y JSON Schema de sus argumentos', async () => {
      const { repository } = setup();

      const tools = await repository.listTools();

      const echo = tools.find(t => t.name === 'echo');

      expect(echo?.description).toBe('Repite el texto');
      expect(echo?.inputSchema['type']).toBe('object');
      expect(Object.keys(echo?.inputSchema['properties'] as object)).toEqual(['text']);
      expect(echo?.inputSchema['required']).toEqual(['text']);
      expect(tools.map(t => t.name).sort()).toEqual(['boom', 'double', 'echo', 'image', 'slow']);
    });

    it('una tool sin descripción sale con cadena vacía', async () => {
      const { repository } = setup({
        build: () => {
          const server = new McpServer({ name: 's', version: '0' });
          server.registerTool('muda', {}, () => ({ content: [] }));
          return server;
        }
      });

      expect((await repository.listTools())[0].description).toBe('');
    });

    it('sigue las páginas que ofrezca el servidor (nextCursor)', async () => {
      const { repository } = setup({
        build: () => {
          const server = new Server({ name: 'paginado', version: '0' }, { capabilities: { tools: {} } });
          const schema = { type: 'object' as const, properties: {} };
          server.setRequestHandler(ListToolsRequestSchema, async request =>
            request.params?.cursor === 'p2'
              ? { tools: [{ name: 'dos', inputSchema: schema }] }
              : { tools: [{ name: 'uno', inputSchema: schema }], nextCursor: 'p2' }
          );
          return server;
        }
      });

      expect((await repository.listTools()).map(t => t.name)).toEqual(['uno', 'dos']);
    });
  });

  describe('callTool', () => {
    it('devuelve el texto del resultado', async () => {
      const { repository } = setup();

      expect(await repository.callTool('echo', { text: 'hola' })).toEqual({
        content: 'eco: hola',
        isError: false
      });
    });

    it('un fallo DE LA TOOL vuelve como resultado con error, no como excepción', async () => {
      const { repository } = setup();

      const result = await repository.callTool('boom', {});

      expect(result.isError).toBeTrue();
      expect(result.content).toContain('kaboom');
    });

    it('un argumento inválido vuelve como resultado, para que el modelo pueda corregirse', async () => {
      const { repository } = setup();

      const result = await repository.callTool('double', { n: 'no soy un número' });

      expect(result.isError).toBeTrue();
      expect(result.content).toMatch(/Invalid arguments|validation/i);
    });

    it('una tool que no existe vuelve como resultado, no como excepción', async () => {
      const { repository } = setup();

      const result = await repository.callTool('inventada', {});

      expect(result.isError).toBeTrue();
      expect(result.content).toMatch(/not found/i);
    });

    it('el contenido que no es texto se sustituye por un aviso', async () => {
      const { repository } = setup();

      expect(await repository.callTool('image', {})).toEqual({
        content: '[contenido no textual: image]',
        isError: false
      });
    });

    it('una cancelación NO se entrega al modelo como resultado: rechaza (el SDK la disfraza de McpError)', async () => {
      const { repository } = setup();
      const controller = new AbortController();

      const pending = repository.callTool('slow', {}, controller.signal);
      setTimeout(() => controller.abort(), 20);

      // Con la guarda de McpError sola, esto RESOLVERÍA con isError y el bucle seguiría.
      await expectAsync(pending).toBeRejected();
    });

    it('cancelar rechaza con un AbortError, y la sesión sigue sirviendo', async () => {
      const { repository, connects } = setup();
      const controller = new AbortController();

      const pending = repository.callTool('slow', {}, controller.signal);
      setTimeout(() => controller.abort(), 20);

      await expectAsync(pending).toBeRejectedWith(jasmine.objectContaining({ name: 'AbortError' }));

      expect((await repository.callTool('echo', { text: 'otra' })).content).toBe('eco: otra');
      expect(connects()).toBe(1);
    });
  });

  // ── Sesión ───────────────────────────────────────────────────────────────

  describe('sesión', () => {
    it('reutiliza la sesión entre llamadas: una sola conexión', async () => {
      const { repository, connects } = setup();

      await repository.listTools();
      await repository.callTool('echo', { text: 'a' });
      await repository.callTool('echo', { text: 'b' });

      expect(connects()).toBe(1);
    });

    it('las llamadas simultáneas comparten la conexión que se está abriendo', async () => {
      const { repository, connects } = setup();

      await Promise.all([
        repository.listTools(),
        repository.callTool('echo', { text: 'a' }),
        repository.callTool('echo', { text: 'b' })
      ]);

      expect(connects()).toBe(1);
    });

    it('si cambia la URL, cierra la sesión anterior y abre otra', async () => {
      const { repository, settings, connects, serverCloses } = setup();
      await repository.listTools();

      settings.url = 'http://otro.test:3000/mcp';
      await repository.listTools();
      await settle();

      expect(connects()).toBe(2);
      expect(serverCloses()).toBe(1);
    });

    it('si cambia el token, también reconecta', async () => {
      const { repository, settings, connects } = setup();
      await repository.listTools();

      settings.token = 'otro-token';
      await repository.listTools();

      expect(connects()).toBe(2);
    });

    it('close() libera la sesión en el servidor, y la siguiente operación reconecta', async () => {
      const { repository, connects, serverCloses } = setup();
      await repository.listTools();

      await repository.close();
      await settle();

      expect(serverCloses()).toBe(1);

      await repository.listTools();

      expect(connects()).toBe(2);
    });

    it('close() sin sesión abierta no falla', async () => {
      await expectAsync(setup().repository.close()).toBeResolved();
    });

    it('close() termina la sesión de verdad (DELETE), no solo cierra el cliente', async () => {
      const terminate = jasmine.createSpy('terminateSession').and.resolveTo();
      const { repository } = setup({
        wrap: transport => Object.assign(transport, { terminateSession: terminate })
      });
      await repository.listTools();

      await repository.close();

      expect(terminate).toHaveBeenCalledTimes(1);
    });

    it('si terminar la sesión falla (el servidor ya no está), close() no se queja', async () => {
      const { repository } = setup({
        wrap: transport => Object.assign(transport, { terminateSession: () => Promise.reject(new Error('sin servidor')) })
      });
      await repository.listTools();

      await expectAsync(repository.close()).toBeResolved();
    });

    it('al destruirse el repositorio libera la sesión', async () => {
      const { repository, serverCloses } = setup();
      await repository.listTools();

      repository.ngOnDestroy();
      await settle();

      expect(serverCloses()).toBe(1);
    });
  });

  // ── Fallos de conexión ───────────────────────────────────────────────────

  describe('fallos de conexión', () => {
    it('si la red falla A MITAD de sesión, se clasifica y la siguiente operación reconecta', async () => {
      const { repository, connects } = setup({
        wrap: (transport, attempt) =>
          attempt === 1 ? failOnce(transport, 'tools/call', new TypeError('Failed to fetch')) : transport
      });
      await repository.listTools();

      await expectAsync(repository.callTool('echo', { text: 'x' })).toBeRejectedWith(
        jasmine.objectContaining({ kind: 'mcp-unreachable' })
      );

      expect((await repository.callTool('echo', { text: 'y' })).content).toBe('eco: y');
      expect(connects()).toBe(2);
    });

    it('si el servidor ya no conoce la sesión (404, se reinició), reintenta UNA vez con una nueva', async () => {
      const { repository, connects } = setup({
        wrap: (transport, attempt) =>
          attempt === 1 ? failOnce(transport, 'tools/call', new StreamableHTTPError(404, 'Session not found')) : transport
      });
      await repository.listTools();

      const result = await repository.callTool('echo', { text: 'otra vez' });

      expect(result.content).toBe('eco: otra vez');
      expect(connects()).toBe(2);
    });

    it('si el 404 se repite, no reintenta sin fin: lo clasifica', async () => {
      const always404 = (transport: InMemoryTransport): Transport => {
        const send = transport.send.bind(transport);
        transport.send = async (message, options) => {
          if ((message as { method?: string }).method === 'tools/call') {
            throw new StreamableHTTPError(404, 'Session not found');
          }
          return send(message, options);
        };
        return transport;
      };
      const { repository, connects } = setup({ wrap: always404 });

      await expectAsync(repository.callTool('echo', { text: 'x' })).toBeRejectedWith(
        jasmine.objectContaining({ kind: 'mcp-error' })
      );

      expect(connects()).toBe(2);
    });

    it('una conexión que falla NO deja la sesión atascada: el siguiente intento reconecta', async () => {
      const { repository, connects } = setup({
        wrap: (transport, attempt) =>
          attempt === 1 ? failOnce(transport, 'initialize', new TypeError('Failed to fetch')) : transport
      });

      await expectAsync(repository.listTools()).toBeRejectedWith(
        jasmine.objectContaining({ kind: 'mcp-unreachable' })
      );
      const tools = await repository.listTools();

      expect(tools.length).toBeGreaterThan(0);
      expect(connects()).toBe(2);
    });
  });

  // ── Configuración ────────────────────────────────────────────────────────

  describe('configuración', () => {
    it('sin URL, sin token o con una URL sin esquema, se niega sin pedir ningún transporte', async () => {
      for (const settings of [
        { url: '  ' },
        { token: '  ' },
        { url: 'mcp.test:3000/mcp' },
        { url: 'ftp://mcp.test/mcp' }
      ]) {
        TestBed.resetTestingModule();
        const { repository, connects } = setup({ settings });

        await expectAsync(repository.listTools()).toBeRejectedWith(
          jasmine.objectContaining({ kind: 'mcp-error' })
        );

        expect(connects()).withContext(JSON.stringify(settings)).toBe(0);
      }
    });

    it('la URL sin esquema dice cómo escribirla', async () => {
      const { repository } = setup({ settings: { url: '192.168.1.10:3000/mcp' } });

      await expectAsync(repository.listTools()).toBeRejectedWith(
        jasmine.objectContaining({ message: jasmine.stringMatching(/http:\/\/192\.168\.1\.10:3000\/mcp/) })
      );
    });

    it('tras un error de configuración, corregirla permite conectar (no queda atascada)', async () => {
      const { repository, settings, connects } = setup({ settings: { token: '' } });

      await expectAsync(repository.listTools()).toBeRejectedWith(jasmine.any(AssistantError));
      settings.token = 'ya-lo-puse';
      const tools = await repository.listTools();

      expect(tools.length).toBeGreaterThan(0);
      expect(connects()).toBe(1);
    });
  });
});

// ── Con el transporte HTTP real y un fetch falso ───────────────────────────

describe('McpToolsRepository con el transporte HTTP real', () => {
  interface Seen {
    url: string;
    authorization: string | null;
  }

  function setupHttp(respond: () => Response | Promise<Response>): {
    repository: McpToolsRepository;
    seen: Seen[];
  } {
    const seen: Seen[] = [];
    const fetchFn = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      seen.push({
        url: String(input),
        authorization: new Headers(init?.headers as HeadersInit).get('authorization')
      });
      return respond();
    };
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        McpToolsRepository,
        { provide: MCP_SETTINGS, useValue: () => ({ url: URL_MCP, token: 'tok' }) },
        { provide: ASSISTANT_FETCH, useValue: fetchFn }
      ]
    });
    return { repository: TestBed.inject(McpToolsRepository), seen };
  }

  it('un 401 se clasifica como «mcp-unauthorized», y manda el token como Bearer a la URL configurada', async () => {
    const { repository, seen } = setupHttp(
      () => new Response(JSON.stringify({ error: 'No autorizado' }), { status: 401 })
    );

    await expectAsync(repository.listTools()).toBeRejectedWith(
      jasmine.objectContaining({ kind: 'mcp-unauthorized' })
    );

    expect(seen[0].url).toBe(URL_MCP);
    expect(seen[0].authorization).toBe('Bearer tok');
  });

  it('un fallo de red se clasifica como «mcp-unreachable»', async () => {
    const { repository } = setupHttp(() => Promise.reject(new TypeError('Failed to fetch')));

    await expectAsync(repository.listTools()).toBeRejectedWith(
      jasmine.objectContaining({ kind: 'mcp-unreachable', message: jasmine.stringMatching(/MCP_CORS_ORIGINS/) })
    );
  });

  it('un 404 sugiere revisar que la URL acabe en /mcp', async () => {
    const { repository } = setupHttp(() => new Response('Not Found', { status: 404 }));

    await expectAsync(repository.listTools()).toBeRejectedWith(
      jasmine.objectContaining({ kind: 'mcp-error', message: jasmine.stringMatching(/\/mcp/) })
    );
  });
});
