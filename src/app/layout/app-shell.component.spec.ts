import { NO_ERRORS_SCHEMA, provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, DeferBlockBehavior, DeferBlockState, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { PlaybackFacade } from '@domains/music/playback/application/playback.facade';
import { LibraryFacade } from '@domains/library/application/library.facade';
import { AssetsPipe } from '@shared/pipes/assets.pipe';
import { PANEL_MEDIA } from '@shared/services/assistant-panel.service';
import { GlobalSearchService } from '@shared/services/global-search.service';
import { KodiSocketService } from '@shared/services/kodi-socket.service';
import { FakeMedia } from '@shared/services/testing/fake-media';
import { ThemeService } from '@shared/services/theme.service';
import { AppShellComponent } from './app-shell.component';

describe('AppShellComponent: asistente', () => {
  let media: FakeMedia;
  let fixture: ComponentFixture<AppShellComponent>;

  const playback = {
    playerInfo: signal(null),
    playerState: signal(null),
    playlist: signal({ items: [] }),
    volume: signal(0),
    isMute: signal(false),
    connect: () => undefined,
    unsubscribe: () => undefined
  };

  async function setup(wide: boolean): Promise<void> {
    media = new FakeMedia(wide);
    TestBed.configureTestingModule({
      deferBlockBehavior: DeferBlockBehavior.Manual,
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: PANEL_MEDIA, useValue: media },
        { provide: PlaybackFacade, useValue: playback },
        { provide: LibraryFacade, useValue: { connect: () => undefined, disconnect: () => undefined } },
        { provide: KodiSocketService, useValue: { isConnected: signal(true), isReconnecting: signal(false) } },
        { provide: GlobalSearchService, useValue: { isSearchVisible: signal(false), searchTerm: signal('') } },
        { provide: ThemeService, useValue: { themeImage: () => '', themeIcon: () => '' } }
      ]
    });
    // Solo interesa la plantilla del armazón, no sus hijos.
    TestBed.overrideComponent(AppShellComponent, {
      set: { imports: [], providers: [{ provide: AssetsPipe, useValue: {} }], schemas: [NO_ERRORS_SCHEMA] }
    });
    fixture = TestBed.createComponent(AppShellComponent);
    await render();
  }

  const render = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
  };
  const query = (selector: string) => (fixture.nativeElement as HTMLElement).querySelector(selector);

  async function openColumn(): Promise<void> {
    fixture.componentInstance.onAssistant();
    await render();
    const [block] = await fixture.getDeferBlocks();
    await block.render(DeferBlockState.Complete);
  }

  it('no monta la columna hasta que se abre, y al cerrarla solo la oculta', async () => {
    await setup(true);

    expect(query('.app-shell__panel')).toBeNull();

    await openColumn();

    expect(query('.app-shell__panel app-assistant-host')).not.toBeNull();
    expect(query('.app-shell__panel--above-bar')).not.toBeNull();

    fixture.componentInstance.onAssistant();
    await render();

    expect(query('.app-shell__panel--hidden app-assistant-host')).not.toBeNull();
  });

  it('en pantalla estrecha el icono lleva a la página', async () => {
    await setup(false);
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);

    fixture.componentInstance.onAssistant();
    await render();

    expect(navigate).toHaveBeenCalledWith(['/assistant']);
    expect(query('.app-shell__panel')).toBeNull();
  });

  it('la barra de reproducción queda fuera del contenido que se estrecha', async () => {
    await setup(true);

    expect(query('.control-nav')).not.toBeNull();
    expect(query('ion-content .control-nav')).toBeNull();
  });
});
