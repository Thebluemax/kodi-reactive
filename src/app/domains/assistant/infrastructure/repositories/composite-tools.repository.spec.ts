import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { FakeToolsRepository } from '../../application/testing/fake-repositories';
import { AssistantError } from '../../domain/entities/assistant-error.entity';
import { MCP_SETTINGS } from '../assistant-connection.tokens';
import { CompositeToolsRepository } from './composite-tools.repository';
import { McpToolsRepository } from './mcp-tools.repository';
import { NativeToolsRepository } from './native-tools.repository';

describe('CompositeToolsRepository', () => {
  let native: FakeToolsRepository & { has(name: string): boolean };
  let mcp: FakeToolsRepository;
  let settings: { url: string; token: string };
  let repository: CompositeToolsRepository;

  beforeEach(() => {
    native = Object.assign(new FakeToolsRepository(['kodi_play_pause']), {
      has: (name: string) => name === 'kodi_play_pause'
    });
    mcp = new FakeToolsRepository(['kodi_play_pause', 'listenbrainz_listens']);
    settings = { url: 'http://pc.local:3000/mcp', token: 't' };
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        CompositeToolsRepository,
        { provide: NativeToolsRepository, useValue: native },
        { provide: McpToolsRepository, useValue: mcp },
        { provide: MCP_SETTINGS, useValue: () => settings }
      ]
    });
    repository = TestBed.inject(CompositeToolsRepository);
  });

  const names = async () => (await repository.listTools()).map(tool => tool.name);

  it('une las dos listas sin repetir nombres', async () => {
    expect(await names()).toEqual(['kodi_play_pause', 'listenbrainz_listens']);
  });

  it('en un nombre repetido ejecuta la nativa; lo demás va al MCP', async () => {
    await names();

    await repository.callTool('kodi_play_pause', {});
    await repository.callTool('listenbrainz_listens', {});

    expect(native.calls.map(call => call.name)).toEqual(['kodi_play_pause']);
    expect(mcp.calls.map(call => call.name)).toEqual(['listenbrainz_listens']);
  });

  for (const [caso, url, token] of [
    ['sin URL', '', 't'],
    ['sin token', 'http://pc.local:3000/mcp', ' ']
  ]) {
    it(`${caso} no contacta con el MCP ni avisa`, async () => {
      settings = { url, token };
      const list = spyOn(mcp, 'listTools').and.callThrough();

      expect(await names()).toEqual(['kodi_play_pause']);
      await repository.callTool('listenbrainz_listens', {});

      expect(list).not.toHaveBeenCalled();
      expect(mcp.calls).toEqual([]);
      expect(repository.takeWarning()).toBeNull();
    });
  }

  it('con el MCP caído sigue con las nativas y avisa una sola vez', async () => {
    const failure = new AssistantError('mcp-unreachable', 'sin respuesta');
    mcp.listToolsError = failure;

    expect(await names()).toEqual(['kodi_play_pause']);
    expect(repository.takeWarning()).toBe(failure);
    expect(repository.takeWarning()).toBeNull();

    await repository.callTool('listenbrainz_listens', {});

    expect(mcp.calls).toEqual([]);
  });

  it('un fallo que no es del MCP no se oculta', async () => {
    mcp.listToolsError = new Error('bug');

    await expectAsync(repository.listTools()).toBeRejectedWithError('bug');
  });

  it('cerrar cierra la sesión del MCP', async () => {
    await repository.close();

    expect(mcp.closed).toBe(1);
  });
});
