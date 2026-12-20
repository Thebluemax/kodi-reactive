import { MAX_RESULT_CHARS } from './assistant-limits';
import { TRUNCATION_MARKER, limitResult } from './result-limit';

describe('limitResult', () => {
  it('un resultado corto no cambia', () => {
    const result = limitResult('hola', 100);

    expect(result.content).toBe('hola');
    expect(result.truncated).toBeFalse();
    expect(result.originalLength).toBe(4);
  });

  it('un resultado exactamente en el límite no se recorta', () => {
    const text = 'a'.repeat(100);

    const result = limitResult(text, 100);

    expect(result.content).toBe(text);
    expect(result.truncated).toBeFalse();
  });

  it('un resultado un carácter por encima se recorta, con el aviso al final', () => {
    const text = 'a'.repeat(101);

    const result = limitResult(text, 100);

    expect(result.truncated).toBeTrue();
    expect(result.content.endsWith(TRUNCATION_MARKER)).toBeTrue();
    expect(result.originalLength).toBe(101);
  });

  it('el resultado recortado, aviso incluido, nunca supera el límite', () => {
    for (const length of [101, 500, 10_000]) {
      const result = limitResult('b'.repeat(length), 200);

      expect(result.content.length).withContext(`${length}`).toBeLessThanOrEqual(200);
    }
  });

  it('conserva el principio del texto original', () => {
    const text = 'inicio-' + 'x'.repeat(500);

    const result = limitResult(text, 100);

    expect(result.content.startsWith('inicio-')).toBeTrue();
  });

  it('por defecto usa MAX_RESULT_CHARS', () => {
    const result = limitResult('c'.repeat(MAX_RESULT_CHARS + 50));

    expect(result.truncated).toBeTrue();
    expect(result.content.length).toBe(MAX_RESULT_CHARS);
  });

  it('una cadena vacía no se recorta', () => {
    expect(limitResult('', 10)).toEqual({ content: '', truncated: false, originalLength: 0 });
  });

  it('si el límite es menor que el aviso, recorta sin aviso pero respeta el límite', () => {
    const result = limitResult('d'.repeat(100), 10);

    expect(result.truncated).toBeTrue();
    expect(result.content).toBe('d'.repeat(10));
  });
});
