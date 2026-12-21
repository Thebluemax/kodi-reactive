import { parseInline } from './inline-markdown';

describe('parseInline', () => {
  it('un texto sin formato es un único segmento', () => {
    expect(parseInline('Hola, ¿qué tal?')).toEqual([{ kind: 'text', text: 'Hola, ¿qué tal?' }]);
  });

  it('una cadena vacía no produce segmentos', () => {
    expect(parseInline('')).toEqual([]);
  });

  it('reconoce negrita, cursiva, negrita con cursiva y código', () => {
    expect(parseInline('Es **pop**, *suave*, ***único*** y `kodi_stop`.')).toEqual([
      { kind: 'text', text: 'Es ' },
      { kind: 'bold', text: 'pop' },
      { kind: 'text', text: ', ' },
      { kind: 'italic', text: 'suave' },
      { kind: 'text', text: ', ' },
      { kind: 'bold-italic', text: 'único' },
      { kind: 'text', text: ' y ' },
      { kind: 'code', text: 'kodi_stop' },
      { kind: 'text', text: '.' }
    ]);
  });

  it('un asterisco de lista o de multiplicación no es formato', () => {
    expect(parseInline('* uno\n4 * 3 * 2')).toEqual([{ kind: 'text', text: '* uno\n4 * 3 * 2' }]);
  });

  it('un marcador sin cerrar (respuesta a medias) se queda como texto', () => {
    expect(parseInline('Tienes **12 can')).toEqual([{ kind: 'text', text: 'Tienes **12 can' }]);
  });

  it('el formato no cruza saltos de línea', () => {
    expect(parseInline('**uno\ndos**')).toEqual([{ kind: 'text', text: '**uno\ndos**' }]);
  });

  it('los marcadores desparejos dejan el asterisco sobrante como texto', () => {
    expect(parseInline('***"Eungenio" Dalí**')).toEqual([
      { kind: 'text', text: '*' },
      { kind: 'bold', text: '"Eungenio" Dalí' }
    ]);
  });

  it('el HTML no se interpreta: queda como texto', () => {
    expect(parseInline('<b>x</b> **y**')).toEqual([
      { kind: 'text', text: '<b>x</b> ' },
      { kind: 'bold', text: 'y' }
    ]);
  });
});
