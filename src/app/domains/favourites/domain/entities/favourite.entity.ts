// ==========================================================================
// DOMAIN ENTITY - Favourite
// ==========================================================================

/** Favorito multimedia de Kodi. No lleva id de biblioteca: solo la ruta. */
export interface Favourite {
  readonly title: string;
  readonly path: string;
  readonly thumbnail: string;
}

export interface KodiFavouriteResponse {
  title?: string;
  type?: string;
  path?: string;
  thumbnail?: string;
}

export class FavouriteFactory {
  /** Solo los de tipo `media` con ruta: el resto no es reproducible desde aquí. */
  static fromKodiResponseList(rawList: KodiFavouriteResponse[]): Favourite[] {
    return rawList
      .filter(raw => raw.type === 'media' && !!raw.path)
      .map(raw => ({
        title: raw.title || raw.path!,
        path: raw.path!,
        thumbnail: raw.thumbnail || ''
      }));
  }
}
