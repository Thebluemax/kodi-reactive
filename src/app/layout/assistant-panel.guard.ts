import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { AssistantPanelService } from '@shared/services/assistant-panel.service';

/**
 * En pantalla ancha la dirección del asistente abre la columna y lleva a la
 * sección por defecto, para no tener dos asistentes a la vista. Va en
 * `canMatch`, antes de descargar la página.
 */
export const assistantAsColumn: CanMatchFn = () => {
  const panel = inject(AssistantPanelService);
  if (!panel.wide()) {
    return true;
  }
  panel.open();
  return inject(Router).parseUrl('/music');
};
