// ==========================================================================
// PRESENTATION - Settings Page Component
// ==========================================================================

import { Component, inject, effect, ChangeDetectionStrategy } from '@angular/core';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonList,
  IonListHeader,
  IonItem,
  IonLabel,
  IonIcon,
  IonRadioGroup,
  IonRadio,
  IonInput,
  IonButton,
  IonSpinner,
  AlertController,
} from '@ionic/angular/standalone';
import { ThemeService, ThemePreference } from '@shared/services/theme.service';
import { KodiConfigService } from '@shared/services/kodi-config.service';
import { NotificationService } from '@shared/services/notification.service';
import { AssistantSettingsComponent } from '@domains/assistant';
import { ListenBrainzConfigService } from '@domains/listenbrainz';
import { LibraryFacade } from '@domains/library/application/library.facade';
import {
  LibraryType,
  LibraryOperation,
} from '@domains/library/domain/entities/library-type.entity';

const LIBRARY_LABELS: Record<LibraryType, string> = {
  [LibraryType.Audio]: 'música',
  [LibraryType.Video]: 'vídeo',
};

const OPERATION_LABELS: Record<LibraryOperation, string> = {
  [LibraryOperation.Scan]: 'Escaneo',
  [LibraryOperation.Clean]: 'Limpieza',
};

@Component({
  selector: 'app-settings-page',
  templateUrl: './settings-page.component.html',
  styleUrls: ['./settings-page.component.scss'],
  imports: [
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonList,
    IonListHeader,
    IonItem,
    IonLabel,
    IonIcon,
    IonRadioGroup,
    IonRadio,
    IonInput,
    IonButton,
    IonSpinner,
    AssistantSettingsComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsPageComponent {
  readonly themeService = inject(ThemeService);
  readonly config = inject(KodiConfigService);
  readonly library = inject(LibraryFacade);
  readonly listenBrainz = inject(ListenBrainzConfigService);

  private readonly alertController = inject(AlertController);
  private readonly notifications = inject(NotificationService);

  // Expuesto al template
  readonly LibraryType = LibraryType;

  constructor() {
    effect(() => {
      const error = this.library.lastError();

      if (error) {
        void this.notifications.error(error);
        this.library.clearError();
      }
    });

    effect(() => {
      const finished = this.library.lastFinished();

      if (finished) {
        const operation = OPERATION_LABELS[finished.operation];
        const target = LIBRARY_LABELS[finished.type];

        void this.notifications.success(`${operation} de ${target} finalizada`);
        this.library.clearFinished();
      }
    });
  }

  // El WebSocket solo se mantiene abierto mientras la página está visible
  onThemeChange(event: CustomEvent): void {
    this.themeService.setTheme(event.detail.value as ThemePreference);
  }

  onWsPortChange(event: CustomEvent): void {
    const port = parseInt(event.detail.value as string, 10);
    if (!isNaN(port) && port > 0 && port <= 65535) {
      this.config.setWsPort(port);
    }
  }

  onListenBrainzUserChange(event: CustomEvent): void {
    this.listenBrainz.setUsername((event.detail.value as string) ?? '');
  }

  onListenBrainzTokenChange(event: CustomEvent): void {
    this.listenBrainz.setToken((event.detail.value as string) ?? '');
  }

  onScan(type: LibraryType): void {
    this.library.scan(type);
  }

  async onClean(type: LibraryType): Promise<void> {
    const alert = await this.alertController.create({
      header: `Limpiar biblioteca de ${LIBRARY_LABELS[type]}`,
      message:
        'Se eliminarán de la base de datos los elementos cuyos archivos ya no existan. ' +
        'Si una unidad de red está desconectada, perderás esas entradas.',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Limpiar',
          role: 'destructive',
          handler: () => {
            this.library.clean(type);
          },
        },
      ],
    });

    await alert.present();
  }
}
