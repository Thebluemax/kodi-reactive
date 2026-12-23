import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Route, provideRouter } from '@angular/router';

import { AssistantPanelService, PANEL_MEDIA } from '@shared/services/assistant-panel.service';
import { FakeMedia } from '@shared/services/testing/fake-media';
import { assistantAsColumn } from './assistant-panel.guard';

describe('assistantAsColumn', () => {
  const run = (wide: boolean) => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: PANEL_MEDIA, useValue: new FakeMedia(wide) }
      ]
    });
    const result = TestBed.runInInjectionContext(() => assistantAsColumn({} as Route, []));
    return { result, panel: TestBed.inject(AssistantPanelService) };
  };

  it('en pantalla estrecha deja entrar en la página', () => {
    expect(run(false).result).toBeTrue();
  });

  it('en pantalla ancha abre la columna y redirige', () => {
    const { result, panel } = run(true);

    expect(String(result)).toBe('/music');
    expect(panel.visible()).toBeTrue();
  });
});
