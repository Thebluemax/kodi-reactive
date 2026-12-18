import { Routes } from '@angular/router';

export const LOCAL_PLAYER_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./components/local-player-page/local-player-page.component').then(
        m => m.LocalPlayerPageComponent
      )
  }
];
