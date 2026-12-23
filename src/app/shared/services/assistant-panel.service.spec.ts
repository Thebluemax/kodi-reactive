import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { AssistantPanelService, PANEL_MEDIA } from './assistant-panel.service';
import { FakeMedia } from './testing/fake-media';

describe('AssistantPanelService', () => {
  let media: FakeMedia;
  let panel: AssistantPanelService;

  beforeEach(() => {
    media = new FakeMedia(true);
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), { provide: PANEL_MEDIA, useValue: media }]
    });
    panel = TestBed.inject(AssistantPanelService);
  });

  it('empieza cerrada y se abre y cierra', () => {
    expect(panel.visible()).toBeFalse();

    panel.toggle();

    expect(panel.visible()).toBeTrue();

    panel.toggle();

    expect(panel.visible()).toBeFalse();
  });

  it('en pantalla estrecha no se ve, y vuelve al ensanchar', () => {
    panel.open();

    media.set(false);

    expect(panel.wide()).toBeFalse();
    expect(panel.visible()).toBeFalse();

    media.set(true);

    expect(panel.visible()).toBeTrue();
  });
});
