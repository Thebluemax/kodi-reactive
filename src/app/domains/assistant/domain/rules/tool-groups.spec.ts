import { ToolInfo } from '../entities/tool-info.entity';
import { ALL_KNOWN_TOOLS, EXPECTED_GROUPS } from '../testing/known-tools.fixture';
import {
  DEFAULT_ACTIVE_GROUPS,
  TOOL_GROUPS,
  ToolGroupId,
  groupOf,
  isOffered,
  offeredTools
} from './tool-groups';

function tool(name: string): ToolInfo {
  return { name, description: `desc ${name}`, inputSchema: { type: 'object' } };
}

describe('tool-groups', () => {
  describe('groupOf', () => {
    it('hay 53 tools conocidas, sin repetidas', () => {
      expect(ALL_KNOWN_TOOLS.length).toBe(53);
      expect(new Set(ALL_KNOWN_TOOLS).size).toBe(53);
    });

    (Object.keys(EXPECTED_GROUPS) as Exclude<ToolGroupId, 'other'>[]).forEach(group => {
      it(`las ${EXPECTED_GROUPS[group].length} tools del grupo «${group}» caen en él`, () => {
        for (const name of EXPECTED_GROUPS[group]) {
          expect(groupOf(name)).withContext(name).toBe(group);
        }
      });
    });

    it('una tool desconocida cae en «other»', () => {
      expect(groupOf('kodi_herramienta_nueva')).toBe('other');
      expect(groupOf('listenbrainz_futura')).toBe('other');
      expect(groupOf('')).toBe('other');
    });

    it('no distingue por prefijo: una tool nueva con prefijo conocido sigue siendo «other»', () => {
      // Fallo seguro: no se asume que `kodi_*` es inofensiva.
      expect(groupOf('kodi_borrar_todo')).toBe('other');
    });
  });

  describe('grupos', () => {
    it('hay nueve, cada uno una vez, con «other» el último', () => {
      const ids = TOOL_GROUPS.map(g => g.id);

      expect(ids).toEqual([
        'playback', 'library', 'queue', 'remote', 'kodi-favourites',
        'maintenance', 'listenbrainz-read', 'listenbrainz-write', 'other'
      ]);
    });

    it('todos tienen etiqueta y descripción para mostrarlos', () => {
      for (const group of TOOL_GROUPS) {
        expect(group.label).withContext(group.id).toBeTruthy();
        expect(group.description).withContext(group.id).toBeTruthy();
      }
    });
  });

  describe('grupos activos por defecto', () => {
    it('son reproducción, biblioteca y cola', () => {
      expect([...DEFAULT_ACTIVE_GROUPS]).toEqual(['playback', 'library', 'queue']);
    });

    it('«other» no está activo por defecto', () => {
      expect(DEFAULT_ACTIVE_GROUPS).not.toContain('other');
    });
  });

  describe('offeredTools', () => {
    const all = ALL_KNOWN_TOOLS.map(tool);

    it('por defecto ofrece solo reproducción, biblioteca y cola', () => {
      const names = offeredTools(all, DEFAULT_ACTIVE_GROUPS).map(t => t.name);
      const expectedCount =
        EXPECTED_GROUPS.playback.length + EXPECTED_GROUPS.library.length + EXPECTED_GROUPS.queue.length;

      expect(names.length).toBe(expectedCount);
      expect(names).toContain('kodi_play_songs');
      expect(names).not.toContain('kodi_clean_audio_library');
      expect(names).not.toContain('listenbrainz_set_feedback');
      expect(names).not.toContain('kodi_remote_up');
    });

    it('activar un grupo añade sus tools', () => {
      const names = offeredTools(all, [...DEFAULT_ACTIVE_GROUPS, 'kodi-favourites']).map(t => t.name);

      expect(names).toContain('kodi_favourite_current');
    });

    it('sin grupos activos no ofrece ninguna', () => {
      expect(offeredTools(all, [])).toEqual([]);
    });

    it('una tool desconocida no se ofrece por defecto, y sí al activar «other»', () => {
      const unknown = [tool('kodi_herramienta_nueva')];

      expect(offeredTools(unknown, DEFAULT_ACTIVE_GROUPS)).toEqual([]);
      expect(offeredTools(unknown, [...DEFAULT_ACTIVE_GROUPS, 'other']).length).toBe(1);
    });

    it('conserva el objeto de la tool intacto', () => {
      const original = tool('kodi_stop');

      expect(offeredTools([original], DEFAULT_ACTIVE_GROUPS)[0]).toBe(original);
    });
  });

  describe('isOffered', () => {
    it('refleja si el grupo de la tool está activo', () => {
      expect(isOffered('kodi_stop', DEFAULT_ACTIVE_GROUPS)).toBeTrue();
      expect(isOffered('kodi_clean_audio_library', DEFAULT_ACTIVE_GROUPS)).toBeFalse();
      expect(isOffered('kodi_clean_audio_library', ['maintenance'])).toBeTrue();
    });
  });
});
