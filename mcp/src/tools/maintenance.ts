// ==========================================================================
// kodi-reactive-mcp — Tools de mantenimiento de biblioteca
// ==========================================================================
// Escanear (buscar items nuevos en las fuentes) y limpiar (quitar los items
// cuyo fichero ya no existe) la biblioteca de audio o de vídeo. Mismas
// operaciones, sin parámetros, que `LibraryKodiRepository` del front.
//
// Escanear solo añade. Limpiar BORRA: con una fuente desmontada (p.ej. el
// disco USB apagado) Kodi ve todos sus ficheros como inexistentes y vacía la
// biblioteca, con lo que se pierden reproducciones y valoraciones. Por eso la
// limpieza exige una confirmación explícita.
// ==========================================================================

import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import { Methods } from '../../../src/app/shared/enums/methods.js';
import type { KodiClient } from '../kodi-client.js';
import { run } from './tool-result.js';

/** Biblioteca sobre la que se opera. */
export type LibraryKind = 'audio' | 'video';

const SCAN_METHODS: Record<LibraryKind, Methods> = {
  audio: Methods.AudioLibraryScan,
  video: Methods.VideoLibraryScan
};

const CLEAN_METHODS: Record<LibraryKind, Methods> = {
  audio: Methods.AudioLibraryClean,
  video: Methods.VideoLibraryClean
};

const LABELS: Record<LibraryKind, string> = {
  audio: 'de audio',
  video: 'de vídeo'
};

/**
 * Inicia el escaneo de la biblioteca. Kodi responde enseguida y escanea en
 * segundo plano, así que "iniciado" no significa "terminado".
 */
export async function scanLibrary(
  kodi: KodiClient,
  kind: LibraryKind
): Promise<string> {
  await kodi.command(SCAN_METHODS[kind]);
  return `Escaneo de la biblioteca ${LABELS[kind]} iniciado (sigue en segundo plano).`;
}

/**
 * Inicia la limpieza de la biblioteca. Exige `confirm: true`: limpiar borra los
 * items cuyo fichero no existe, y con una fuente desmontada eso es toda la
 * biblioteca. Sin confirmación no se envía nada a Kodi.
 */
export async function cleanLibrary(
  kodi: KodiClient,
  kind: LibraryKind,
  confirm: boolean
): Promise<string> {
  if (confirm !== true) {
    throw new Error(
      `Limpiar la biblioteca ${LABELS[kind]} borra los items cuyo fichero no ` +
        'existe; con una fuente desmontada eso la vaciaría. Repite la orden con ' +
        'confirm=true una vez comprobado que las fuentes están montadas.'
    );
  }
  await kodi.command(CLEAN_METHODS[kind]);
  return `Limpieza de la biblioteca ${LABELS[kind]} iniciada (sigue en segundo plano).`;
}

/** Registra las tools de mantenimiento en el servidor MCP. */
export function registerMaintenanceTools(
  server: McpServer,
  kodi: KodiClient
): void {
  server.registerTool(
    'kodi_scan_audio_library',
    {
      description:
        'Escanea las fuentes de música en busca de canciones nuevas. Solo ' +
        'añade; sigue en segundo plano.'
    },
    () => run(() => scanLibrary(kodi, 'audio'))
  );

  server.registerTool(
    'kodi_scan_video_library',
    {
      description:
        'Escanea las fuentes de vídeo en busca de películas y series nuevas. ' +
        'Solo añade; sigue en segundo plano.'
    },
    () => run(() => scanLibrary(kodi, 'video'))
  );

  const confirmShape = {
    confirm: z
      .literal(true)
      .describe(
        'Debe ser true. Confirma que las fuentes están montadas: limpiar ' +
          'borra de la biblioteca los items cuyo fichero no existe.'
      )
  };

  server.registerTool(
    'kodi_clean_audio_library',
    {
      description:
        'DESTRUCTIVA. Limpia la biblioteca de música: borra los items cuyo ' +
        'fichero ya no existe. Con una fuente desmontada (disco apagado) ' +
        'vaciaría la biblioteca y se perderían reproducciones y valoraciones. ' +
        'Comprueba antes que las fuentes están montadas.',
      inputSchema: confirmShape
    },
    ({ confirm }) => run(() => cleanLibrary(kodi, 'audio', confirm))
  );

  server.registerTool(
    'kodi_clean_video_library',
    {
      description:
        'DESTRUCTIVA. Limpia la biblioteca de vídeo: borra los items cuyo ' +
        'fichero ya no existe. Con una fuente desmontada vaciaría la ' +
        'biblioteca y se perderían reproducciones y valoraciones. Comprueba ' +
        'antes que las fuentes están montadas.',
      inputSchema: confirmShape
    },
    ({ confirm }) => run(() => cleanLibrary(kodi, 'video', confirm))
  );
}
