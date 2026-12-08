import { Synx } from '@aperturesyndicate/synx-format';
import { readFileSync } from 'node:fs';
import type { FieldSchema, FieldType, ModelSchema, SchemaFile } from './ir.js';

export class SchemaParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SchemaParseError';
  }
}

const PRIMITIVE_TYPES = new Set(['string', 'int', 'integer', 'float', 'number', 'bool', 'boolean']);
const NUMERIC_TYPES = new Set(['int', 'integer', 'float', 'number']);

export function parseSchemaFromFile(filePath: string): SchemaFile {
  return parseSchemaFromText(readFileSync(filePath, 'utf-8'));
}

export function parseSchemaFromText(text: string): SchemaFile {
  const obj = Synx.parse(text);
  const models: ModelSchema[] = [];

  for (const [name, raw] of Object.entries(obj)) {
    if (name === '__synx') continue;
    if (!isRecord(raw)) {
      throw new SchemaParseError(`model "${name}" must be a block of fields`);
    }
    models.push(normalizeModel(name, raw));
  }
  return { models };
}

function normalizeModel(name: string, raw: Record<string, unknown>): ModelSchema {
  const description = typeof raw.description === 'string' ? raw.description : undefined;
  const fields: FieldSchema[] = [];

  for (const [fieldName, value] of Object.entries(raw)) {
    if (fieldName === '__synx' || fieldName === 'description') continue;
    if (!isRecord(value)) {
      throw new SchemaParseError(`${name}.${fieldName}: field must be a block (got ${typeof value})`);
    }
    fields.push(normalizeField(name, fieldName, value));
  }
  return { name, fields, description };
}

function normalizeField(modelName: string, fieldName: string, raw: Record<string, unknown>): FieldSchema {
  const typeRaw = raw.type;
  if (typeof typeRaw !== 'string') {
    throw new SchemaParseError(`${modelName}.${fieldName}: missing "type"`);
  }

  const type = resolveType(modelName, fieldName, typeRaw, raw);

  const required = raw.required === true;
  const description = typeof raw.description === 'string' ? raw.description : undefined;

  const constraints = {
    min: numericConstraint(raw.min),
    max: numericConstraint(raw.max),
    minLength: numericConstraint(raw.minLength ?? raw.min_length),
    maxLength: numericConstraint(raw.maxLength ?? raw.max_length),
    pattern: typeof raw.pattern === 'string' ? raw.pattern : undefined,
    format: typeof raw.format === 'string' ? raw.format : undefined,
  };

  // Strip undefined keys so emitted JSON Schema is clean.
  for (const k of Object.keys(constraints) as Array<keyof typeof constraints>) {
    if (constraints[k] === undefined) delete constraints[k];
  }

  return { name: fieldName, type, required, description, constraints };
}

function resolveType(
  modelName: string,
  fieldName: string,
  typeRaw: string,
  field: Record<string, unknown>,
): FieldType {
  const t = typeRaw.toLowerCase();

  switch (t) {
    case 'string':
      return { kind: 'string' };
    case 'int':
    case 'integer':
      return { kind: 'int' };
    case 'float':
    case 'number':
      return { kind: 'float' };
    case 'bool':
    case 'boolean':
      return { kind: 'bool' };

    case 'enum': {
      const values = parseEnumValues(field.values);
      if (values.length === 0) {
        throw new SchemaParseError(`${modelName}.${fieldName}: enum requires non-empty "values"`);
      }
      return { kind: 'enum', values };
    }

    case 'ref': {
      const target = field.of;
      if (typeof target !== 'string' || target.length === 0) {
        throw new SchemaParseError(`${modelName}.${fieldName}: ref requires "of: <ModelName>"`);
      }
      return { kind: 'ref', model: target };
    }

    case 'array': {
      const innerRaw = field.of;
      if (typeof innerRaw !== 'string' || innerRaw.length === 0) {
        throw new SchemaParseError(`${modelName}.${fieldName}: array requires "of: <type>"`);
      }
      const inner = resolveInnerType(innerRaw);
      return { kind: 'array', of: inner };
    }

    default:
      throw new SchemaParseError(
        `${modelName}.${fieldName}: unknown type "${typeRaw}". Expected one of: string, int, float, bool, array, ref, enum`,
      );
  }
}

/** Parse a leaf type spec for `array.of`. Either a primitive or a model name (treated as ref). */
function resolveInnerType(raw: string): FieldType {
  const t = raw.toLowerCase();
  if (PRIMITIVE_TYPES.has(t)) {
    if (t === 'string') return { kind: 'string' };
    if (t === 'bool' || t === 'boolean') return { kind: 'bool' };
    if (NUMERIC_TYPES.has(t)) return t === 'float' || t === 'number' ? { kind: 'float' } : { kind: 'int' };
  }
  // model reference
  return { kind: 'ref', model: raw };
}

/**
 * Accepts SYNX list, JSON array string, bracketed bare-word list, or
 * pipe/comma-separated string.
 *
 * SYNX keeps unquoted brackets verbatim (so `values [a, b, c]` lands as the
 * string `"[a, b, c]"`), which is not valid JSON. We strip outer brackets
 * before splitting so all four authoring styles work the same:
 *   values [admin, user, guest]    →  ["admin", "user", "guest"]
 *   values admin, user, guest      →  ["admin", "user", "guest"]
 *   values admin|user|guest        →  ["admin", "user", "guest"]
 *   values ["admin","user"]        →  ["admin", "user"]   (real JSON)
 */
function parseEnumValues(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map((v) => String(v));
  if (typeof raw !== 'string') return [];
  let trimmed = raw.trim();

  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed.map((v) => String(v));
    } catch {
      // strip bare brackets and fall through to split
      trimmed = trimmed.replace(/^\[/, '').replace(/\]$/, '');
    }
  }
  return trimmed.split(/[|,]/).map((s) => s.trim()).filter((s) => s.length > 0);
}

function numericConstraint(v: unknown): number | undefined {
  return typeof v === 'number' ? v : undefined;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}
