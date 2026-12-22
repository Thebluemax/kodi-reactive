// ==========================================================================
// INFRASTRUCTURE - Tools nativas: contrato común
// ==========================================================================
// Una tool nativa es una definición (nombre, descripción, JSON Schema) más una
// función sobre un puerto mínimo hacia Kodi. Nombres, descripciones y
// parámetros son los del servidor MCP (`mcp/src/tools`): los grupos y la
// confirmación se deciden por nombre.
// ==========================================================================

/** Lo único que una tool necesita de Kodi. */
export interface KodiPort {
  query<T>(method: string, params?: Record<string, unknown> | unknown[]): Promise<T>;
  command(method: string, params?: Record<string, unknown> | unknown[]): Promise<void>;
}

export interface PropertySchema {
  readonly type: 'string' | 'integer' | 'number' | 'boolean' | 'array';
  readonly description?: string;
  readonly enum?: readonly string[];
  readonly minimum?: number;
  readonly maximum?: number;
  readonly minItems?: number;
  readonly items?: PropertySchema;
}

export interface ObjectSchema extends Readonly<Record<string, unknown>> {
  readonly type: 'object';
  readonly properties: Readonly<Record<string, PropertySchema>>;
  readonly required?: readonly string[];
}

/** Argumentos ya validados contra el esquema. */
export type ToolArgs = Readonly<Record<string, any>>;

/** `P` es el puerto que la tool necesita: Kodi o ListenBrainz. */
export interface NativeTool<P = KodiPort> {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: ObjectSchema;
  run(port: P, args: ToolArgs): Promise<unknown>;
}

export function objectSchema(
  properties: Readonly<Record<string, PropertySchema>> = {},
  required: readonly string[] = []
): ObjectSchema {
  return { type: 'object', properties, ...(required.length ? { required } : {}) };
}

function matches(schema: PropertySchema, value: unknown): boolean {
  switch (schema.type) {
    case 'string':
      return typeof value === 'string' && (!schema.enum || schema.enum.includes(value));
    case 'boolean':
      return typeof value === 'boolean';
    case 'integer':
    case 'number':
      return (
        typeof value === 'number' &&
        Number.isFinite(value) &&
        (schema.type === 'number' || Number.isInteger(value)) &&
        (schema.minimum === undefined || value >= schema.minimum) &&
        (schema.maximum === undefined || value <= schema.maximum)
      );
    case 'array':
      return (
        Array.isArray(value) &&
        value.length >= (schema.minItems ?? 0) &&
        value.every(item => !schema.items || matches(schema.items, item))
      );
  }
}

function expected(schema: PropertySchema): string {
  if (schema.enum) {
    return `uno de: ${schema.enum.join(', ')}`;
  }
  const range = [
    schema.minimum !== undefined ? `mínimo ${schema.minimum}` : '',
    schema.maximum !== undefined ? `máximo ${schema.maximum}` : '',
    schema.minItems !== undefined ? `al menos ${schema.minItems} elemento(s)` : ''
  ].filter(Boolean);
  const type = schema.type === 'array' ? `lista de ${schema.items?.type ?? 'valores'}` : schema.type;
  return range.length ? `${type}, ${range.join(', ')}` : type;
}

/**
 * Comprueba los argumentos y descarta los que el esquema no declara.
 * Lanza nombrando el argumento que está mal.
 */
export function validateArgs(
  schema: ObjectSchema,
  args: Readonly<Record<string, unknown>>
): ToolArgs {
  const valid: Record<string, unknown> = {};
  for (const [name, property] of Object.entries(schema.properties)) {
    const value = args[name];
    if (value === undefined) {
      if (schema.required?.includes(name)) {
        throw new Error(`Falta el argumento obligatorio "${name}".`);
      }
      continue;
    }
    if (!matches(property, value)) {
      throw new Error(`Argumento "${name}" no válido: se esperaba ${expected(property)}.`);
    }
    valid[name] = value;
  }
  return valid;
}
