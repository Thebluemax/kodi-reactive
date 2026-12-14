// ==========================================================================
// APPLICATION - ListenBrainz Config Service
// ==========================================================================
// Persiste lo que el usuario aporta: su nombre de usuario de ListenBrainz y,
// opcionalmente, la URL de un proxy. Mismo patron que KodiConfigService:
// valores en localStorage, expuestos como signals.
//
// ListenBrainz no envia cabeceras CORS y en produccion el add-on es estatico
// (sin servidor que las anada), asi que quien quiera usar la seccion en
// produccion apunta este proxy a un reenvio propio hacia api.listenbrainz.org.
// Vacio = se llama directamente al valor del entorno.
// ==========================================================================

import { Injectable, computed, signal } from '@angular/core';
import { environment } from 'src/environments/environment';

const USERNAME_KEY = 'listenbrainz-username';
const PROXY_KEY = 'listenbrainz-proxy-url';

@Injectable({ providedIn: 'root' })
export class ListenBrainzConfigService {
  /** Nombre de usuario guardado, o cadena vacia si no hay ninguno. */
  readonly username = signal<string>(this.load(USERNAME_KEY));

  /** URL de proxy opcional; vacia = llamada directa. */
  readonly proxyUrl = signal<string>(this.load(PROXY_KEY));

  /**
   * Raiz de la API que usa el repositorio. Con proxy, cuelga `/1` de el; sin
   * proxy, el valor del entorno (en desarrollo, el proxy local ops/proxy.js).
   */
  readonly baseUrl = computed(() => {
    const proxy = this.proxyUrl();
    return proxy ? `${proxy.replace(/\/+$/, '')}/1` : environment.listenBrainzApiUrl;
  });

  setUsername(username: string): void {
    this.setOrClear(USERNAME_KEY, this.username, username);
  }

  clearUsername(): void {
    this.clear(USERNAME_KEY, this.username);
  }

  setProxyUrl(url: string): void {
    this.setOrClear(PROXY_KEY, this.proxyUrl, url);
  }

  clearProxyUrl(): void {
    this.clear(PROXY_KEY, this.proxyUrl);
  }

  private setOrClear(key: string, target: ReturnType<typeof signal<string>>, value: string): void {
    const trimmed = value.trim();

    if (!trimmed) {
      this.clear(key, target);
      return;
    }

    target.set(trimmed);
    localStorage.setItem(key, trimmed);
  }

  private clear(key: string, target: ReturnType<typeof signal<string>>): void {
    target.set('');
    localStorage.removeItem(key);
  }

  private load(key: string): string {
    return (localStorage.getItem(key) ?? '').trim();
  }
}
