// ==========================================================================
// APPLICATION - Codec helper
// ==========================================================================
// Adivina el tipo MIME de audio por la extension del archivo, para poder
// comprobar el soporte del navegador (canPlayType) antes de intentar cargar.
// Si no se reconoce la extension, devuelve '' y se deja que lo decida el
// propio elemento al reproducir.
// ==========================================================================

const EXTENSION_MIME: Record<string, string> = {
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  oga: 'audio/ogg',
  ogg: 'audio/ogg',
  opus: 'audio/ogg; codecs=opus',
  flac: 'audio/flac',
  wav: 'audio/wav',
  weba: 'audio/webm'
};

/** Tipo MIME probable de un archivo por su extension, o '' si no se conoce. */
export function guessAudioMime(file: string): string {
  const match = /\.([a-z0-9]+)$/i.exec(file.trim());
  if (!match) {
    return '';
  }
  return EXTENSION_MIME[match[1].toLowerCase()] ?? '';
}
