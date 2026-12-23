// ==========================================================================
// Assistant Domain Routes
// ==========================================================================
// La página, cuando la pantalla no da para la columna. Este archivo NO se
// reexporta desde `index.ts`; se carga con `import()` desde `layout.routes.ts`.
// ==========================================================================

import { Routes } from '@angular/router';
import { AssistantHostComponent } from './components/assistant-host/assistant-host.component';

export const ASSISTANT_ROUTES: Routes = [{ path: '', component: AssistantHostComponent }];
