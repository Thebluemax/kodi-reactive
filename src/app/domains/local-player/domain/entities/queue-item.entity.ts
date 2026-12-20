// ==========================================================================
// DOMAIN ENTITY - Queue Item
// ==========================================================================
// Una pista reproducible en la cola del reproductor local. Es un subconjunto
// de `Track` de `music/`: solo lo necesario para sonar y mostrarse. Se mapea
// desde `Track` con `QueueItemFactory`.
// ==========================================================================

import { Track } from '@domains/music/track/domain/entities/track.entity';

export interface QueueItem {
  readonly songId: number;
  readonly title: string;
  readonly album: string;
  readonly artists: string[];
  /** Duracion en segundos (0 si se desconoce). */
  readonly duration: number;
  /** Ruta del archivo en Kodi; de aqui se resuelve la URL de streaming. */
  readonly file: string;
  /** Miniatura/caratula (ruta de Kodi, puede ir vacia). */
  readonly thumbnail: string;
}

export class QueueItemFactory {
  static fromTrack(track: Track): QueueItem {
    return {
      songId: track.songId,
      title: track.title || track.label || '',
      album: track.album,
      artists: track.artists,
      duration: track.duration,
      file: track.file,
      thumbnail: track.thumbnail
    };
  }

  static fromTracks(tracks: Track[]): QueueItem[] {
    return tracks
      .filter(track => !!track.file)
      .map(track => QueueItemFactory.fromTrack(track));
  }

  /** Nombre de artista para mostrar; cadena vacia si no hay. */
  static artistLabel(item: QueueItem): string {
    return item.artists.join(', ');
  }
}
