// ==========================================================================
// APPLICATION - ListenBrainz Config Service
// ==========================================================================
// Persiste lo que el usuario aporta: su nombre de usuario de ListenBrainz y,
// si quiere que el asistente escriba (playlists y favoritos), su token.
// Mismo patron que KodiConfigService: valor en localStorage, expuesto como
// signal.
//
// La API publica de ListenBrainz envia cabeceras CORS (Access-Control-Allow-
// Origin: *), asi que se llama directamente desde el navegador y no hace falta
// proxy, ni en desarrollo ni en produccion.
// ==========================================================================

import { Injectable, signal } from '@angular/core';
import { environment } from 'src/environments/environment';

const USERNAME_KEY = 'listenbrainz-username';
const TOKEN_KEY = 'listenbrainz-token';

@Injectable({ providedIn: 'root' })
export class ListenBrainzConfigService {
  /** Nombre de usuario guardado, o cadena vacia si no hay ninguno. */
  readonly username = signal<string>(this.load(USERNAME_KEY));

  /** Token de usuario, opcional; solo se usa para escribir. */
  readonly token = signal<string>(this.load(TOKEN_KEY));

  /** Raiz de la API publica de ListenBrainz (valor del entorno). */
  readonly baseUrl = (): string => environment.listenBrainzApiUrl;

  setUsername(username: string): void {
    const trimmed = username.trim();

    if (!trimmed) {
      this.clearUsername();
      return;
    }

    this.username.set(trimmed);
    localStorage.setItem(USERNAME_KEY, trimmed);
  }

  clearUsername(): void {
    this.username.set('');
    localStorage.removeItem(USERNAME_KEY);
  }

  setToken(token: string): void {
    const trimmed = token.trim();
    this.token.set(trimmed);
    if (trimmed) {
      localStorage.setItem(TOKEN_KEY, trimmed);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  }

  private load(key: string): string {
    return (localStorage.getItem(key) ?? '').trim();
  }
}
