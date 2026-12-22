import { ALL_KNOWN_TOOLS } from '../testing/known-tools.fixture';
import { CONTEXT_LENGTH, DEFAULT_MODEL, MAX_RESULT_CHARS, MAX_TOOL_ROUNDS } from './assistant-limits';
import { TRUNCATION_MARKER } from './result-limit';
import { SYSTEM_PROMPT, systemPromptFor } from './system-prompt';

describe('system prompt y límites', () => {
  it('el prompt describe el flujo de ids para lanzar canciones de un artista', () => {
    const artists = SYSTEM_PROMPT.indexOf('kodi_list_artists');
    const songs = SYSTEM_PROMPT.indexOf('kodi_list_songs');
    const play = SYSTEM_PROMPT.indexOf('kodi_play_songs');

    expect(artists).toBeGreaterThan(-1);
    expect(songs).toBeGreaterThan(artists);
    expect(play).toBeGreaterThan(songs);
  });

  it('para poner un artista basta su id, sin listar canciones', () => {
    expect(SYSTEM_PROMPT).toContain('2) kodi_play con ese artistid');
  });

  it('toda tool que el prompt nombra existe (no se queda desfasado)', () => {
    const mentioned = SYSTEM_PROMPT.match(/\b(?:kodi|listenbrainz)_[a-z_]+/g) ?? [];

    expect(mentioned.length).toBeGreaterThan(0);
    for (const name of mentioned) {
      expect(ALL_KNOWN_TOOLS).withContext(name).toContain(name);
    }
  });

  it('el prompt dice que no se inventen identificadores', () => {
    expect(SYSTEM_PROMPT).toContain('No inventes identificadores');
  });

  it('los valores de partida son los acordados', () => {
    expect(DEFAULT_MODEL).toBe('qwen3:8b');
    expect(MAX_TOOL_ROUNDS).toBe(8);
    expect(MAX_RESULT_CHARS).toBe(3000);
    expect(CONTEXT_LENGTH).toBe(8192);
  });

  it('el límite de resultado cabe con holgura en la ventana de contexto', () => {
    // ~4 caracteres por token: un resultado entero no debe ocupar la ventana.
    expect(MAX_RESULT_CHARS / 4).toBeLessThan(CONTEXT_LENGTH / 2);
    expect(MAX_RESULT_CHARS).toBeGreaterThan(TRUNCATION_MARKER.length * 10);
  });

  it('dice qué día es y cuál fue el año pasado', () => {
    const prompt = systemPromptFor(new Date(2026, 11, 22));

    expect(prompt).toContain('22 de diciembre de 2026');
    expect(prompt).toContain('«el último año» y 2025 son range="year"');
    expect(prompt).toContain('2026, range="this_year"');
  });
});
