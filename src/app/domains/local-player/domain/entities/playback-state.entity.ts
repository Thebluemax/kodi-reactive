// ==========================================================================
// DOMAIN ENTITY - Playback State
// ==========================================================================
// Estado de transporte del reproductor local. Discriminado para separar
// "cargando", "sonando", "en pausa" y "error de pista" (p. ej. formato no
// reproducible), que la vista muestra de forma distinta.
// ==========================================================================

export enum TransportStatus {
  /** Sin pista cargada. */
  Idle = 'idle',
  /** Resolviendo URL o cargando el audio. */
  Loading = 'loading',
  /** Sonando. */
  Playing = 'playing',
  /** Pausado. */
  Paused = 'paused',
  /** La pista actual no se pudo reproducir (formato no soportado, red, etc.). */
  Error = 'error'
}

export interface PlaybackState {
  readonly status: TransportStatus;
  /** Indice de la pista actual en la cola, o -1 si no hay. */
  readonly currentIndex: number;
  /** Posicion actual en segundos. */
  readonly position: number;
  /** Duracion de la pista actual en segundos (0 si se desconoce). */
  readonly duration: number;
  /** Volumen en [0, 1]. */
  readonly volume: number;
  /** Silenciado: el audio no suena, pero `volume` conserva el nivel a restaurar. */
  readonly isMute: boolean;
  /** Mensaje de error de la pista actual, si `status === Error`. */
  readonly error: string | null;
}

export const INITIAL_PLAYBACK_STATE: PlaybackState = {
  status: TransportStatus.Idle,
  currentIndex: -1,
  position: 0,
  duration: 0,
  volume: 1,
  isMute: false,
  error: null
};
