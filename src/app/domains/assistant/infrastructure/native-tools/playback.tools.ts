// ==========================================================================
// INFRASTRUCTURE - Tools nativas de reproducción
// ==========================================================================

import { Methods } from '@shared/enums/methods';
import { KodiPort, NativeTool, objectSchema } from './native-tool';

interface ActivePlayer {
  readonly playerid: number;
  readonly type: string;
}

const NOTHING_PLAYING = 'No hay nada reproduciéndose en Kodi.';

/** Primer reproductor activo, o `null` si no hay nada reproduciéndose. */
async function activePlayer(kodi: KodiPort): Promise<ActivePlayer | null> {
  const players = await kodi.query<ActivePlayer[]>(Methods.PlayerGetActivePlayers);
  return players.length > 0 ? players[0] : null;
}

/** Ejecuta `work` sobre el reproductor activo, si lo hay. */
async function withPlayer(
  kodi: KodiPort,
  work: (player: ActivePlayer) => Promise<string>
): Promise<string> {
  const player = await activePlayer(kodi);
  return player ? work(player) : NOTHING_PLAYING;
}

/** El MBID de la grabación, con el nombre que piden las tools de ListenBrainz. */
function withRecordingMbid(item: Record<string, unknown> | undefined) {
  if (!item) {
    return null;
  }
  const { musicbrainztrackid, ...rest } = item;
  return musicbrainztrackid ? { ...rest, recording_mbid: musicbrainztrackid } : rest;
}

async function playbackStatus(kodi: KodiPort): Promise<unknown> {
  const [app, player] = await Promise.all([
    kodi.query<{ volume: number; muted: boolean }>(Methods.ApplicationGetProperties, [
      ['volume', 'muted']
    ]),
    activePlayer(kodi)
  ]);

  if (!player) {
    return { playing: false, paused: false, volume: app.volume, muted: app.muted };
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

  // `speed` 0 = pausado; distinto de «nada reproduciéndose».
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

function goTo(kodi: KodiPort, to: 'next' | 'previous'): Promise<string> {
  return withPlayer(kodi, async player => {
    await kodi.command('Player.GoTo', [player.playerid, to]);
    return to === 'next' ? 'Siguiente.' : 'Anterior.';
  });
}

export const PLAYBACK_TOOLS: readonly NativeTool[] = [
  {
    name: 'kodi_ping',
    description: 'Comprueba que las herramientas responden. No consulta a Kodi.',
    inputSchema: objectSchema(),
    run: async () => 'kodi-reactive OK'
  },
  {
    name: 'kodi_playback_status',
    description:
      'Devuelve qué está reproduciendo Kodi (item con su género y recording_mbid, y progreso) y el ' +
      'volumen, o indica que no hay nada reproduciéndose.',
    inputSchema: objectSchema(),
    run: playbackStatus
  },
  {
    name: 'kodi_play_pause',
    description: 'Alterna entre reproducir y pausar el reproductor activo.',
    inputSchema: objectSchema(),
    run: kodi =>
      withPlayer(kodi, async player => {
        const result = await kodi.query<{ speed: number }>('Player.PlayPause', [player.playerid]);
        return result.speed === 0 ? 'Reproducción en pausa.' : 'Reproduciendo.';
      })
  },
  {
    name: 'kodi_stop',
    description: 'Detiene la reproducción del reproductor activo.',
    inputSchema: objectSchema(),
    run: kodi =>
      withPlayer(kodi, async player => {
        await kodi.command('Player.Stop', [player.playerid]);
        return 'Reproducción detenida.';
      })
  },
  {
    name: 'kodi_next',
    description: 'Salta a la pista o vídeo siguiente.',
    inputSchema: objectSchema(),
    run: kodi => goTo(kodi, 'next')
  },
  {
    name: 'kodi_previous',
    description: 'Salta a la pista o vídeo anterior.',
    inputSchema: objectSchema(),
    run: kodi => goTo(kodi, 'previous')
  },
  {
    name: 'kodi_set_volume',
    description: 'Fija el volumen de Kodi (0-100).',
    inputSchema: objectSchema({ volume: { type: 'integer', minimum: 0, maximum: 100 } }, ['volume']),
    run: async (kodi, { volume }) => {
      const applied = await kodi.query<number>(Methods.ApplicationSetVolume, [volume]);
      return `Volumen fijado a ${applied}.`;
    }
  },
  {
    name: 'kodi_set_mute',
    description: 'Silencia (true) o reactiva (false) el sonido de Kodi.',
    inputSchema: objectSchema({ mute: { type: 'boolean' } }, ['mute']),
    run: async (kodi, { mute }) => {
      const muted = await kodi.query<boolean>('Application.SetMute', [mute]);
      return muted ? 'Silenciado.' : 'Sonido reactivado.';
    }
  }
];
