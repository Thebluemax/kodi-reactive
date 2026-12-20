// ==========================================================================
// Local Player Domain Providers
// ==========================================================================

import { Provider } from '@angular/core';
import { StreamUrlResolver } from './domain/repositories/stream-url-resolver.repository';
import { StreamUrlKodiRepository } from './infrastructure/repositories/stream-url-kodi.repository';
import { AudioEngine, HtmlAudioEngine } from './application/audio-engine';

export const LOCAL_PLAYER_PROVIDERS: Provider[] = [
  {
    provide: StreamUrlResolver,
    useClass: StreamUrlKodiRepository
  },
  {
    provide: AudioEngine,
    useClass: HtmlAudioEngine
  }
];
