import type { JsonSchemaDocument, JsonSchemaObject, JsonSchemaProperty } from './gen-json.js';

export interface ValidationError {
  path: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
}

/**
 * Validate `data` against the named model in a JSON Schema doc produced by
 * `genJsonSchema()`. This is a hand-rolled validator that covers the subset
 * synx-schema emits — no external JSON Schema library required.
 */
export function validate(data: unknown, doc: JsonSchemaDocument, modelName: string): ValidationResult {
  const root = doc.definitions[modelName];
  if (!root) {
    return { valid: false, errors: [{ path: '', message: `unknown model: ${modelName}` }] };
  }
  const errors: ValidationError[] = [];
  validateObject(data, root, '', errors, doc);
  return { valid: errors.length === 0, errors };
}

function validateObject(
  value: unknown,
  schema: JsonSchemaObject,
  path: string,
  errors: ValidationError[],
  doc: JsonSchemaDocument,
): void {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    errors.push({ path, message: `expected object, got ${typeName(value)}` });
    return;
  }
  const obj = value as Record<string, unknown>;

  for (const req of schema.required ?? []) {
    if (!(req in obj)) {
      errors.push({ path: joinPath(path, req), message: `missing required field` });
    }
  }
  for (const [key, prop] of Object.entries(schema.properties)) {
    if (!(key in obj)) continue; // optional and not provided
    validateProperty(obj[key], prop, joinPath(path, key), errors, doc);
  }
  if (schema.additionalProperties === false) {
    for (const key of Object.keys(obj)) {
      if (!(key in schema.properties)) {
        errors.push({ path: joinPath(path, key), message: `unexpected additional property` });
      }
    }
  }
}

function validateProperty(
  value: unknown,
  prop: JsonSchemaProperty,
  path: string,
  errors: ValidationError[],
  doc: JsonSchemaDocument,
): void {
  if (prop.$ref) {
    const refName = prop.$ref.replace(/^#\/definitions\//, '');
    const target = doc.definitions[refName];
    if (!target) {
      errors.push({ path, message: `unknown $ref ${prop.$ref}` });
      return;
    }
    validateObject(value, target, path, errors, doc);
    return;
  }

  switch (prop.type) {
    case 'string':
      validateString(value, prop, path, errors);
      return;
    case 'integer':
      validateInt(value, prop, path, errors);
      return;
    case 'number':
      validateNumber(value, prop, path, errors);
      return;
    case 'boolean':
      if (typeof value !== 'boolean') errors.push({ path, message: `expected boolean, got ${typeName(value)}` });
      return;
    case 'array':
      validateArray(value, prop, path, errors, doc);
      return;
  }
}

function validateString(value: unknown, prop: JsonSchemaProperty, path: string, errors: ValidationError[]): void {
  if (typeof value !== 'string') {
    errors.push({ path, message: `expected string, got ${typeName(value)}` });
    return;
  }
  if (prop.minLength !== undefined && value.length < prop.minLength) {
    errors.push({ path, message: `string shorter than minLength (${value.length} < ${prop.minLength})` });
  }
  if (prop.maxLength !== undefined && value.length > prop.maxLength) {
    errors.push({ path, message: `string longer than maxLength (${value.length} > ${prop.maxLength})` });
  }
  if (prop.pattern !== undefined) {
    const re = safeRegex(prop.pattern);
    if (re && !re.test(value)) {
      errors.push({ path, message: `string does not match pattern /${prop.pattern}/` });
    }
  }
  if (prop.enum && !prop.enum.includes(value)) {
    errors.push({ path, message: `value "${value}" not in enum [${prop.enum.join(', ')}]` });
  }
}

function validateInt(value: unknown, prop: JsonSchemaProperty, path: string, errors: ValidationError[]): void {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    errors.push({ path, message: `expected integer, got ${typeName(value)}` });
    return;
  }
  validateNumericRange(value, prop, path, errors);
}

function validateNumber(value: unknown, prop: JsonSchemaProperty, path: string, errors: ValidationError[]): void {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    errors.push({ path, message: `expected number, got ${typeName(value)}` });
    return;
  }
  validateNumericRange(value, prop, path, errors);
}

function validateNumericRange(value: number, prop: JsonSchemaProperty, path: string, errors: ValidationError[]): void {
  if (prop.minimum !== undefined && value < prop.minimum) {
    errors.push({ path, message: `value below minimum (${value} < ${prop.minimum})` });
  }
  if (prop.maximum !== undefined && value > prop.maximum) {
    errors.push({ path, message: `value above maximum (${value} > ${prop.maximum})` });
  }
}

function validateArray(
  value: unknown,
  prop: JsonSchemaProperty,
  path: string,
  errors: ValidationError[],
  doc: JsonSchemaDocument,
): void {
  if (!Array.isArray(value)) {
    errors.push({ path, message: `expected array, got ${typeName(value)}` });
    return;
  }
  if (!prop.items) return;
  value.forEach((item, i) => {
    validateProperty(item, prop.items as JsonSchemaProperty, `${path}[${i}]`, errors, doc);
  });
}

function joinPath(base: string, segment: string): string {
  return base.length === 0 ? segment : `${base}.${segment}`;
}

function typeName(v: unknown): string {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  return typeof v;
}

function safeRegex(pattern: string): RegExp | undefined {
  try {
    return new RegExp(pattern);
  } catch {
    return undefined;
  }
}
