// ==========================================================================
// INFRASTRUCTURE - Stream URL Kodi Repository
// ==========================================================================
// Implementa StreamUrlResolver hablando JSON-RPC con Kodi (Files.PrepareDownload)
// y componiendo la URL contra el webserver HTTP de Kodi. Mismo mecanismo que
// FileKodiRepository.getDownloadUrl del dominio `files`. SOLO LECTURA.
// ==========================================================================

import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import { StreamUrlResolver } from '../../domain/repositories/stream-url-resolver.repository';
import { KodiRpcService } from '@shared/services/kodi-rpc.service';
import { KodiConfigService } from '@shared/services/kodi-config.service';
import { Methods } from '@shared/enums/methods';

interface KodiPrepareDownloadResult {
  protocol?: string;
  mode?: string;
  details?: { path?: string };
}

@Injectable({
  providedIn: 'root'
})
export class StreamUrlKodiRepository extends StreamUrlResolver {
  private readonly rpc = inject(KodiRpcService);
  /** Solo para componer la URL de media, no para hablar JSON-RPC. */
  private readonly config = inject(KodiConfigService);

  resolve(file: string): Observable<string> {
    return this.rpc
      .query<KodiPrepareDownloadResult>(Methods.FilesPrepareDownload, { path: file })
      .pipe(
        map(result => {
          const relative = result.details?.path;

          if (!relative) {
            throw new Error('Kodi no ha devuelto una ruta reproducible para la pista');
          }

          // En modo redirect la ruta ya es absoluta.
          return relative.startsWith('http')
            ? relative
            : `${this.config.httpBaseUrl}/${relative.replace(/^\//, '')}`;
        })
      );
  }
}
