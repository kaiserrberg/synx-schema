import { describe, it, expect } from 'vitest';
import { parseSchemaFromText, SchemaParseError } from '../src/lib/parse.js';

describe('parseSchemaFromText', () => {
  it('parses a single model with primitives', () => {
    const s = parseSchemaFromText(`!active

User
  id
    type int
    required true
  name
    type string
    minLength 1
`);
    expect(s.models).toHaveLength(1);
    const u = s.models[0]!;
    expect(u.name).toBe('User');
    expect(u.fields).toHaveLength(2);
    expect(u.fields[0]).toMatchObject({
      name: 'id',
      required: true,
      type: { kind: 'int' },
    });
    expect(u.fields[1]?.constraints.minLength).toBe(1);
  });

  it('parses array<primitive>', () => {
    const s = parseSchemaFromText(`!active

User
  tags
    type array
    of string
`);
    expect(s.models[0]?.fields[0]?.type).toEqual({ kind: 'array', of: { kind: 'string' } });
  });

  it('parses array<ref>', () => {
    const s = parseSchemaFromText(`!active

User
  posts
    type array
    of Post
`);
    expect(s.models[0]?.fields[0]?.type).toEqual({
      kind: 'array',
      of: { kind: 'ref', model: 'Post' },
    });
  });

  it('parses ref', () => {
    const s = parseSchemaFromText(`!active

Post
  authorId
    type ref
    of User
`);
    expect(s.models[0]?.fields[0]?.type).toEqual({ kind: 'ref', model: 'User' });
  });

  it('parses enum from inline JSON', () => {
    const s = parseSchemaFromText(`!active

User
  role
    type enum
    values [admin, user, guest]
`);
    expect(s.models[0]?.fields[0]?.type).toEqual({
      kind: 'enum',
      values: ['admin', 'user', 'guest'],
    });
  });

  it('parses enum from pipe-separated string', () => {
    const s = parseSchemaFromText(`!active

User
  role
    type enum
    values admin|user|guest
`);
    expect(s.models[0]?.fields[0]?.type).toEqual({
      kind: 'enum',
      values: ['admin', 'user', 'guest'],
    });
  });

  it('parses multiple models', () => {
    const s = parseSchemaFromText(`!active

User
  id
    type int
Post
  id
    type int
`);
    expect(s.models.map((m) => m.name)).toEqual(['User', 'Post']);
  });

  it('captures model and field descriptions', () => {
    const s = parseSchemaFromText(`!active

User
  description A registered user
  id
    type int
    description Primary key
`);
    expect(s.models[0]?.description).toBe('A registered user');
    expect(s.models[0]?.fields[0]?.description).toBe('Primary key');
  });

  it('rejects unknown type', () => {
    expect(() => parseSchemaFromText(`!active

User
  id
    type frob
`)).toThrow(SchemaParseError);
  });

  it('rejects missing type', () => {
    expect(() => parseSchemaFromText(`!active

User
  id
    required true
`)).toThrow(SchemaParseError);
  });
});
