/** Field type — what shape a single field holds. */
export type FieldType =
  | { kind: 'string' }
  | { kind: 'int' }
  | { kind: 'float' }
  | { kind: 'bool' }
  | { kind: 'array'; of: FieldType }
  | { kind: 'ref'; model: string }
  | { kind: 'enum'; values: string[] };

/** Per-field constraints carried alongside the type. */
export interface FieldConstraints {
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  format?: string;
}

export interface FieldSchema {
  name: string;
  type: FieldType;
  required: boolean;
  description?: string;
  constraints: FieldConstraints;
}

export interface ModelSchema {
  name: string;
  fields: FieldSchema[];
  description?: string;
}

export interface SchemaFile {
  models: ModelSchema[];
}
