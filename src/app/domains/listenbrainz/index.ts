// ==========================================================================
// ListenBrainz Domain - Public API
// ==========================================================================

// Domain - Entities
export { Listen, ListenFactory } from './domain/entities/listen.entity';
export {
  StatEntry,
  ActivityBucket,
  StatsRange,
  StatEntryFactory
} from './domain/entities/stats.entity';

// Domain - Repository (interface)
export { ListenBrainzRepository } from './domain/repositories/listenbrainz.repository';

// Application
export { ListenBrainzConfigService } from './application/listenbrainz-config.service';
export {
  ListenBrainzFacade,
  HistoryView,
  StatsView,
  ViewStatus
} from './application/listenbrainz.facade';

// Presentation
export { ListenBrainzPageComponent } from './presentation/components/listenbrainz-page/listenbrainz-page.component';
export { LISTENBRAINZ_ROUTES } from './presentation/listenbrainz.routes';

// Infrastructure - Providers
export { LISTENBRAINZ_PROVIDERS } from './listenbrainz.providers';
