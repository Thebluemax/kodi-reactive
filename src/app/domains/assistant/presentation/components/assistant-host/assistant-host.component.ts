// ==========================================================================
// PRESENTATION - Assistant Host
// ==========================================================================
// Pinta la página del asistente con un único inyector para toda la app, de modo
// que la columna y la ruta comparten conversación, turno en curso y sesión MCP.
// ==========================================================================

import { NgComponentOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  EnvironmentInjector,
  Injectable,
  createEnvironmentInjector,
  inject
} from '@angular/core';

import { ASSISTANT_PROVIDERS } from '../../assistant.providers';
import { AssistantPageComponent } from '../assistant-page/assistant-page.component';

/** `providedIn: 'root'` en un fichero diferido: se crea la primera vez que se pide. */
@Injectable({ providedIn: 'root' })
export class AssistantInjector {
  readonly injector = createEnvironmentInjector(ASSISTANT_PROVIDERS, inject(EnvironmentInjector));
}

@Component({
  selector: 'app-assistant-host',
  standalone: true,
  imports: [NgComponentOutlet],
  template: '<ng-container *ngComponentOutlet="page; environmentInjector: injector" />',
  styleUrl: './assistant-host.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AssistantHostComponent {
  readonly page = AssistantPageComponent;
  readonly injector = inject(AssistantInjector).injector;
}
