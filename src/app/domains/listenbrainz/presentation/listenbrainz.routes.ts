// ==========================================================================
// ListenBrainz Domain Routes
// ==========================================================================

import { Routes } from '@angular/router';
import { ListenBrainzPageComponent } from './components/listenbrainz-page/listenbrainz-page.component';

export const LISTENBRAINZ_ROUTES: Routes = [
  {
    path: '',
    component: ListenBrainzPageComponent
  }
];
