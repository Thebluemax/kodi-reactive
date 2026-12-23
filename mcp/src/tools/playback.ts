// ==========================================================================
// kodi-reactive-mcp — Tools de reproducción (Player.* / Application.*)
// ==========================================================================
// Control del reproductor de Kodi: qué suena, play/pausa, stop, anterior,
// siguiente, volumen y silenciar. La lógica vive en funciones puras sobre un
// KodiClient (testables con fetch falso); `registerPlaybackTools` solo las
// cablea al McpServer.
// ==========================================================================

import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import { Methods } from '../../../src/app/shared/enums/methods.js';
import type { KodiClient } from '../kodi-client.js';

/** Reproductor activo que devuelve Kodi. */
interface ActivePlayer {
  readonly playerid: number;
  readonly type: string;
}

/** Volumen y silencio de la aplicación. */
interface AppVolume {
  readonly volume: number;
  readonly muted: boolean;
}

/**
 * Primer reproductor activo, o `null` si no hay nada reproduciéndose.
 *
 * Kodi puede tener a la vez un reproductor de audio y otro de vídeo; aquí se
 * toma el primero, que para el control de música basta. Una tool de vídeo que
 * necesite elegir el reproductor por tipo tendría que afinar esto.
 */
export async function getActivePlayer(
  kodi: KodiClient
): Promise<ActivePlayer | null> {
  const players = await kodi.query<ActivePlayer[]>(
    Methods.PlayerGetActivePlayers
  );
  return players.length > 0 ? players[0] : null;
}

/** El MBID de la grabación, con el nombre que piden las tools de ListenBrainz. */
function withRecordingMbid(item: Record<string, unknown> | undefined) {
  if (!item) {
    return null;
  }
  const { musicbrainztrackid, ...rest } = item;
  return musicbrainztrackid ? { ...rest, recording_mbid: musicbrainztrackid } : rest;
}

/** Estado de reproducción: qué suena y el volumen, o que no hay nada. */
export async function playbackStatus(kodi: KodiClient): Promise<unknown> {
  const [app, player] = await Promise.all([
    kodi.query<AppVolume>(Methods.ApplicationGetProperties, [
      ['volume', 'muted']
    ]),
    getActivePlayer(kodi)
  ]);

  if (!player) {
    return {
      playing: false,
      paused: false,
      volume: app.volume,
      muted: app.muted
    };
  }

  const [properties, item] = await Promise.all([
    kodi.query<Record<string, unknown>>(Methods.PlayerGetProperties, [
      player.playerid,
      ['speed', 'position', 'percentage', 'time', 'totaltime']
    ]),
    kodi.query<{ item?: Record<string, unknown> }>(Methods.PlayerGetItem, [
      player.playerid,
      ['title', 'artist', 'album', 'genre', 'duration', 'file', 'musicbrainztrackid']
    ])
  ]);

  // `speed` 0 = pausado; distinto de "nada reproduciéndose" (sin player/item).
  const speed = typeof properties['speed'] === 'number' ? properties['speed'] : 0;

  return {
    playing: speed !== 0,
    paused: speed === 0,
    player,
    properties,
    item: withRecordingMbid(item.item),
    volume: app.volume,
    muted: app.muted
  };
}

/** Mensaje devuelto por una acción de transporte sin reproductor activo. */
const NOTHING_PLAYING = 'No hay nada reproduciéndose en Kodi.';

/** Alterna play/pausa en el reproductor activo. */
export async function playPause(kodi: KodiClient): Promise<string> {
  const player = await getActivePlayer(kodi);
  if (!player) {
    return NOTHING_PLAYING;
  }
  const result = await kodi.query<{ speed: number }>('Player.PlayPause', [
    player.playerid
  ]);
  return result.speed === 0 ? 'Reproducción en pausa.' : 'Reproduciendo.';
}

/** Detiene el reproductor activo. */
export async function stop(kodi: KodiClient): Promise<string> {
  const player = await getActivePlayer(kodi);
  if (!player) {
    return NOTHING_PLAYING;
  }
  await kodi.command('Player.Stop', [player.playerid]);
  return 'Reproducción detenida.';
}

/** Salta a la pista siguiente o anterior del reproductor activo. */
export async function goTo(
  kodi: KodiClient,
  to: 'next' | 'previous'
): Promise<string> {
  const player = await getActivePlayer(kodi);
  if (!player) {
    return NOTHING_PLAYING;
  }
  await kodi.command('Player.GoTo', [player.playerid, to]);
  return to === 'next' ? 'Siguiente.' : 'Anterior.';
}

/** Fija el volumen de la aplicación (0-100). */
export async function setVolume(
  kodi: KodiClient,
  volume: number
): Promise<string> {
  const applied = await kodi.query<number>(Methods.ApplicationSetVolume, [
    volume
  ]);
  return `Volumen fijado a ${applied}.`;
}

/** Silencia o reactiva el sonido de la aplicación. */
export async function setMute(
  kodi: KodiClient,
  mute: boolean
): Promise<string> {
  const muted = await kodi.query<boolean>('Application.SetMute', [mute]);
  return muted ? 'Silenciado.' : 'Sonido reactivado.';
}

/** Envuelve una acción de tool: traduce un fallo a resultado de error MCP. */
async function run(
  work: () => Promise<unknown>
): Promise<{ content: { type: 'text'; text: string }[]; isError?: boolean }> {
  try {
    const data = await work();
    const text = typeof data === 'string' ? data : JSON.stringify(data);
    return { content: [{ type: 'text', text }] };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { content: [{ type: 'text', text: message }], isError: true };
  }
}

/** Registra las tools de reproducción en el servidor MCP. */
export function registerPlaybackTools(server: McpServer, kodi: KodiClient): void {
  server.registerTool(
    'kodi_playback_status',
    {
      description:
        'Devuelve qué está reproduciendo Kodi (item con su género y recording_mbid, y progreso) y el ' +
        'volumen, o indica que no hay nada reproduciéndose.'
    },
    () => run(() => playbackStatus(kodi))
  );

  server.registerTool(
    'kodi_play_pause',
    { description: 'Alterna entre reproducir y pausar el reproductor activo.' },
    () => run(() => playPause(kodi))
  );

  server.registerTool(
    'kodi_stop',
    { description: 'Detiene la reproducción del reproductor activo.' },
    () => run(() => stop(kodi))
  );

  server.registerTool(
    'kodi_next',
    { description: 'Salta a la pista o vídeo siguiente.' },
    () => run(() => goTo(kodi, 'next'))
  );

  server.registerTool(
    'kodi_previous',
    { description: 'Salta a la pista o vídeo anterior.' },
    () => run(() => goTo(kodi, 'previous'))
  );

  server.registerTool(
    'kodi_set_volume',
    {
      description: 'Fija el volumen de Kodi (0-100).',
      inputSchema: { volume: z.number().int().min(0).max(100) }
    },
    ({ volume }) => run(() => setVolume(kodi, volume))
  );

  server.registerTool(
    'kodi_set_mute',
    {
      description: 'Silencia (true) o reactiva (false) el sonido de Kodi.',
      inputSchema: { mute: z.boolean() }
    },
    ({ mute }) => run(() => setMute(kodi, mute))
  );
}
