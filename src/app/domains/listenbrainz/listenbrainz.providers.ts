// ==========================================================================
// ListenBrainz Domain Providers
// ==========================================================================

import { Provider } from '@angular/core';
import { ListenBrainzRepository } from './domain/repositories/listenbrainz.repository';
import { ListenBrainzHttpRepository } from './infrastructure/repositories/listenbrainz-http.repository';

export const LISTENBRAINZ_PROVIDERS: Provider[] = [
  {
    provide: ListenBrainzRepository,
    useClass: ListenBrainzHttpRepository
  }
];
