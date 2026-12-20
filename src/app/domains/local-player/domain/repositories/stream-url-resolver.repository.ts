// ==========================================================================
// DOMAIN REPOSITORY - Stream URL Resolver (Interface/Contract)
// ==========================================================================
// Resuelve la URL HTTP reproducible de una pista a partir de su ruta de
// archivo en Kodi. SOLO LECTURA: no modifica nada en Kodi.
// ==========================================================================

import { Observable } from 'rxjs';

export abstract class StreamUrlResolver {
  /**
   * Devuelve una URL HTTP por la que el navegador puede reproducir el archivo.
   * @param file Ruta del archivo en Kodi (`Track.file`).
   */
  abstract resolve(file: string): Observable<string>;
}
