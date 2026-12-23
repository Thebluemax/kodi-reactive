import { Component, inject, OnDestroy, OnInit, ChangeDetectionStrategy, signal, effect, computed } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router, NavigationEnd } from '@angular/router';
import { IonRouterOutlet, IonHeader, IonIcon, IonToolbar, IonMenu, IonButton, IonButtons, IonSearchbar, IonContent, IonMenuToggle } from '@ionic/angular/standalone';
import { AssetsPipe } from '@shared/pipes/assets.pipe';
import { Subject } from 'rxjs';
import { filter, takeUntil } from 'rxjs/operators';
import { CurrentPlayListComponent } from '@domains/music/playlist';
import { CurrentTrackComponent, PlayerControlComponent, SoundComponent } from '@domains/music/player';
import { PlaybackFacade } from '@domains/music/playback/application/playback.facade';
import { GlobalSearchService } from '@shared/services/global-search.service';
import { ThemeService } from '@shared/services/theme.service';
import { KodiSocketService } from '@shared/services/kodi-socket.service';
import { AssistantPanelService } from '@shared/services/assistant-panel.service';
import { AssistantHostComponent } from '@domains/assistant/presentation/components/assistant-host/assistant-host.component';
import { LibraryFacade } from '@domains/library/application/library.facade';
import { FavouriteToggleComponent } from '@domains/favourites';

@Component({
  selector: 'app-shell',
  templateUrl: './app-shell.component.html',
  styleUrls: ['./app-shell.component.scss'],
  imports: [
    AssistantHostComponent,
    CurrentPlayListComponent,
    IonRouterOutlet,
    FavouriteToggleComponent,
    CurrentTrackComponent,
    PlayerControlComponent,
    SoundComponent,
    IonHeader,
    IonIcon,
    IonToolbar,
    IonMenu,
    IonButton,
    IonButtons,
    IonSearchbar,
    IonContent,
    IonMenuToggle,
  ],
  providers: [AssetsPipe],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AppShellComponent implements OnInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly titleService = inject(Title);
  private readonly destroy$ = new Subject<void>();
  readonly playBackFacade = inject(PlaybackFacade);
  private readonly socket = inject(KodiSocketService);
  private readonly library = inject(LibraryFacade);

  /** Estado de la conexion con Kodi, para poder decirlo en la barra. */
  readonly isKodiConnected = this.socket.isConnected;
  readonly isKodiReconnecting = this.socket.isReconnecting;
  readonly globalSearch = inject(GlobalSearchService);
  readonly themeService = inject(ThemeService);
  readonly assistantPanel = inject(AssistantPanelService);

  /**
   * Oculta la barra de reproduccion de Kodi (`.control-nav`) en las rutas que
   * tienen su propia barra: el mando (`/remote`) y el reproductor local
   * (`/local-player`). Asi no se ven dos barras de transporte a la vez. El
   * asistente (`/assistant`) tambien la oculta: su caja de entrada ocupa ese
   * mismo borde inferior y la barra fija la taparia.
   */
  readonly hidePlaybackBar = signal(false);

  private readonly assetsPipe = inject(AssetsPipe);

  readonly controlBgUrl = computed(() => {
    const track = this.playBackFacade.playerInfo();
    const src = track?.fanart || track?.thumbnail || '';
    if (!src) return '';
    return this.assetsPipe.transform(src);
  });

  // Si la ventana se ensancha estando en la página del asistente, pasa a la columna.
  private readonly widenEffect = effect(() => {
    if (this.assistantPanel.wide() && this.router.url.startsWith('/assistant')) {
      this.assistantPanel.open();
      void this.router.navigateByUrl('/music');
    }
  });

  private readonly titleEffect = effect(() => {
    const track = this.playBackFacade.playerInfo();
    if (track?.title) {
      const artist = track.artist?.length ? ` - ${track.artist.join(', ')}` : '';
      this.titleService.setTitle(`${track.title}${artist}`);
    } else {
      this.titleService.setTitle('Kodi Ready');
    }
  });

  ngOnInit(): void {
    this.playBackFacade.connect();
    // Los eventos de biblioteca escuchan desde el arranque, no solo mientras
    // Ajustes esta a la vista: comparten socket con el reproductor, asi que no
    // cuesta una conexion mas.
    this.library.connect();

    // Detect initial route
    this.hidePlaybackBar.set(this.shouldHideBar(this.router.url));

    // Listen for route changes
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntil(this.destroy$)
      )
      .subscribe(event => {
        this.hidePlaybackBar.set(this.shouldHideBar(event.urlAfterRedirects));
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.playBackFacade.unsubscribe();
    this.library.disconnect();
  }

  navigateTo(section: string): void {
    this.router.navigate([`/${section}`]);
  }

  /** Rutas con barra de transporte propia, donde se oculta la de Kodi. */
  private shouldHideBar(url: string): boolean {
    return (
      url.startsWith('/remote') ||
      url.startsWith('/local-player') ||
      url.startsWith('/assistant')
    );
  }

  /** Silencia/reactiva el audio de Kodi (barra global). */
  toggleMute(): void {
    this.playBackFacade.toggleMute();
  }

  updateVolume(event: number): void {
    this.playBackFacade.updateVolume(event);
  }

  onPlaylistChanged(): void {
    this.playBackFacade.getPlaylist();
  }

  /** En ancha abre y cierra la columna; en estrecha va a la página. */
  onAssistant(): void {
    if (this.assistantPanel.wide()) {
      this.assistantPanel.toggle();
    } else {
      this.navigateTo('assistant');
    }
  }

  onSearch(event: CustomEvent): void {
    const value = (event.detail.value as string) || '';
    this.globalSearch.setSearchTerm(value);
  }
}
