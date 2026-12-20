import { MAX_RESULT_CHARS } from '../rules/assistant-limits';
import { TRUNCATION_MARKER } from '../rules/result-limit';
import { ToolCall, ToolResultFactory } from './tool-result.entity';

const call: ToolCall = { id: 'call-1', name: 'kodi_stop', arguments: {} };

describe('ToolResultFactory', () => {
  describe('executed', () => {
    it('una ejecución correcta es «ok» y conserva el contenido', () => {
      const result = ToolResultFactory.executed(call, { content: 'Reproducción detenida.', isError: false });

      expect(result).toEqual({
        callId: 'call-1',
        toolName: 'kodi_stop',
        content: 'Reproducción detenida.',
        outcome: 'ok',
        truncated: false
      });
    });

    it('una ejecución con error es «error» (el modelo la recibe como resultado)', () => {
      const result = ToolResultFactory.executed(call, { content: 'Kodi no responde', isError: true });

      expect(result.outcome).toBe('error');
      expect(result.content).toBe('Kodi no responde');
    });

    it('acota un resultado demasiado largo y lo marca como recortado', () => {
      const result = ToolResultFactory.executed(call, {
        content: 'x'.repeat(MAX_RESULT_CHARS * 2),
        isError: false
      });

      expect(result.truncated).toBeTrue();
      expect(result.content.length).toBeLessThanOrEqual(MAX_RESULT_CHARS);
      expect(result.content.endsWith(TRUNCATION_MARKER)).toBeTrue();
    });

    it('un error muy largo también se acota', () => {
      const result = ToolResultFactory.executed(call, {
        content: 'e'.repeat(MAX_RESULT_CHARS + 1),
        isError: true
      });

      expect(result.outcome).toBe('error');
      expect(result.truncated).toBeTrue();
    });
  });

  describe('rejected', () => {
    it('dice al modelo que el usuario rechazó y que no repita la acción', () => {
      const result = ToolResultFactory.rejected(call);

      expect(result.outcome).toBe('rejected');
      expect(result.callId).toBe('call-1');
      expect(result.content).toContain('rechazado');
      expect(result.content).toContain('No la repitas');
      expect(result.truncated).toBeFalse();
    });
  });

  describe('unavailable', () => {
    it('dice al modelo que esa tool no estaba disponible, nombrándola', () => {
      const result = ToolResultFactory.unavailable({ ...call, name: 'kodi_clean_audio_library' });

      expect(result.outcome).toBe('unavailable');
      expect(result.content).toContain('kodi_clean_audio_library');
      expect(result.content).toContain('no está disponible');
    });
  });
});
