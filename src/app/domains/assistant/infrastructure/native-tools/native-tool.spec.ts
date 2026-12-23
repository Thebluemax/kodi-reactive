import { objectSchema, validateArgs } from './native-tool';

describe('validateArgs', () => {
  const schema = objectSchema(
    {
      volume: { type: 'integer', minimum: 0, maximum: 100 },
      type: { type: 'string', enum: ['movie', 'tvshow'] },
      songids: { type: 'array', items: { type: 'integer' }, minItems: 1 }
    },
    ['volume']
  );

  it('devuelve los argumentos declarados y descarta el resto', () => {
    expect(validateArgs(schema, { volume: 50, sobra: 1 })).toEqual({ volume: 50 });
  });

  it('exige los obligatorios', () => {
    expect(() => validateArgs(schema, {})).toThrowError(/"volume"/);
  });

  for (const [caso, args] of [
    ['tipo equivocado', { volume: '50' }],
    ['decimal donde va un entero', { volume: 1.5 }],
    ['por encima del máximo', { volume: 150 }],
    ['por debajo del mínimo', { volume: -1 }],
    ['fuera del enumerado', { volume: 1, type: 'album' }],
    ['lista vacía', { volume: 1, songids: [] }],
    ['elemento de otro tipo', { volume: 1, songids: ['a'] }],
    ['nulo', { volume: null }]
  ] as const) {
    it(`rechaza: ${caso}`, () => {
      expect(() => validateArgs(schema, args)).toThrowError(/no válido/);
    });
  }
});
