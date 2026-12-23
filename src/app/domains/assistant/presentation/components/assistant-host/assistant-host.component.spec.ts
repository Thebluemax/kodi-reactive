import { provideHttpClient } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular/standalone';

import { AssistantFacade } from '../../../application/assistant.facade';
import { AssistantHostComponent, AssistantInjector } from './assistant-host.component';

describe('AssistantHostComponent', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [AssistantHostComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideIonicAngular(),
        provideRouter([]),
        provideHttpClient()
      ]
    });
  });

  it('dos vistas comparten la conversación, y cerrar una no la pierde', async () => {
    const first = TestBed.createComponent(AssistantHostComponent);
    first.detectChanges();
    await first.whenStable();
    const facade = () => TestBed.inject(AssistantInjector).injector.get(AssistantFacade);
    const before = facade();

    first.destroy();
    const second = TestBed.createComponent(AssistantHostComponent);
    second.detectChanges();

    expect(second.componentInstance.injector).toBe(first.componentInstance.injector);
    expect(facade()).toBe(before);
    expect(second.nativeElement.querySelector('app-assistant-page')).not.toBeNull();
  });
});
