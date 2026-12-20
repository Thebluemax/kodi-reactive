import { ALL_KNOWN_TOOLS, EXPECTED_SENSITIVE } from '../testing/known-tools.fixture';
import { isSensitive } from './sensitive-tools';

describe('isSensitive', () => {
  EXPECTED_SENSITIVE.forEach(name => {
    it(`«${name}» es sensible`, () => {
      expect(isSensitive(name)).toBeTrue();
    });
  });

  it('el resto de las 53 tools conocidas NO son sensibles', () => {
    const rest = ALL_KNOWN_TOOLS.filter(name => !EXPECTED_SENSITIVE.includes(name));

    expect(rest.length).toBe(53 - EXPECTED_SENSITIVE.length);
    for (const name of rest) {
      expect(isSensitive(name)).withContext(name).toBeFalse();
    }
  });

  it('kodi_play_songs, los favoritos de Kodi, el control y las lecturas no lo son', () => {
    for (const name of [
      'kodi_play_songs',
      'kodi_play',
      'kodi_playlist_add',
      'kodi_favourite_current',
      'kodi_unfavourite_current',
      'kodi_stop',
      'kodi_set_volume',
      'kodi_list_songs',
      'listenbrainz_top_artists',
      'listenbrainz_list_loves'
    ]) {
      expect(isSensitive(name)).withContext(name).toBeFalse();
    }
  });

  it('una tool desconocida SÍ es sensible (fallo seguro)', () => {
    expect(isSensitive('kodi_herramienta_nueva')).toBeTrue();
    expect(isSensitive('listenbrainz_futura')).toBeTrue();
    expect(isSensitive('')).toBeTrue();
  });
});
