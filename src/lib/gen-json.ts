import type { FieldSchema, FieldType, ModelSchema, SchemaFile } from './ir.js';

export interface JsonSchemaProperty {
  type?: string;
  $ref?: string;
  items?: JsonSchemaProperty;
  enum?: string[];
  pattern?: string;
  format?: string;
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  description?: string;
}

export interface JsonSchemaObject {
  type: 'object';
  properties: Record<string, JsonSchemaProperty>;
  required?: string[];
  additionalProperties: false;
  description?: string;
}

export interface JsonSchemaDocument {
  $schema: string;
  definitions: Record<string, JsonSchemaObject>;
}

export function genJsonSchema(schema: SchemaFile): JsonSchemaDocument {
  const definitions: Record<string, JsonSchemaObject> = {};
  for (const model of schema.models) {
    definitions[model.name] = modelToJsonSchema(model);
  }
  return {
    $schema: 'http://json-schema.org/draft-07/schema#',
    definitions,
  };
}

function modelToJsonSchema(model: ModelSchema): JsonSchemaObject {
  const properties: Record<string, JsonSchemaProperty> = {};
  const required: string[] = [];
  for (const field of model.fields) {
    properties[field.name] = fieldToJsonProperty(field);
    if (field.required) required.push(field.name);
  }
  const out: JsonSchemaObject = {
    type: 'object',
    properties,
    additionalProperties: false,
  };
  if (required.length > 0) out.required = required;
  if (model.description) out.description = model.description;
  return out;
}

function fieldToJsonProperty(field: FieldSchema): JsonSchemaProperty {
  const base = typeToJsonProperty(field.type);
  const c = field.constraints;
  if (c.min !== undefined) base.minimum = c.min;
  if (c.max !== undefined) base.maximum = c.max;
  if (c.minLength !== undefined) base.minLength = c.minLength;
  if (c.maxLength !== undefined) base.maxLength = c.maxLength;
  if (c.pattern !== undefined) base.pattern = c.pattern;
  if (c.format !== undefined) base.format = c.format;
  if (field.description) base.description = field.description;
  return base;
}

function typeToJsonProperty(type: FieldType): JsonSchemaProperty {
  switch (type.kind) {
    case 'string': return { type: 'string' };
    case 'int': return { type: 'integer' };
    case 'float': return { type: 'number' };
    case 'bool': return { type: 'boolean' };
    case 'enum': return { type: 'string', enum: type.values };
    case 'ref': return { $ref: `#/definitions/${type.model}` };
    case 'array': return { type: 'array', items: typeToJsonProperty(type.of) };
  }
}
