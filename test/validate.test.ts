import { describe, it, expect } from 'vitest';
import { parseSchemaFromText } from '../src/lib/parse.js';
import { genJsonSchema } from '../src/lib/gen-json.js';
import { validate } from '../src/lib/validate.js';

const SCHEMA = `!active

User
  id
    type int
    required true
    min 1
  name
    type string
    required true
    minLength 1
    maxLength 100
  email
    type string
    pattern ^[^@]+@[^@]+$
  age
    type int
    min 0
    max 150
  role
    type enum
    values [admin, user, guest]
`;

const doc = genJsonSchema(parseSchemaFromText(SCHEMA));

describe('validate', () => {
  it('accepts a valid object', () => {
    const r = validate(
      { id: 42, name: 'Alice', email: 'alice@example.com', age: 30, role: 'admin' },
      doc,
      'User',
    );
    expect(r.valid).toBe(true);
    expect(r.errors).toHaveLength(0);
  });

  it('rejects missing required field', () => {
    const r = validate({ name: 'Alice' }, doc, 'User');
    expect(r.valid).toBe(false);
    expect(r.errors.some((e) => e.path === 'id' && /missing required/.test(e.message))).toBe(true);
  });

  it('rejects wrong type', () => {
    const r = validate({ id: 'not-a-number', name: 'Alice' }, doc, 'User');
    expect(r.valid).toBe(false);
    expect(r.errors.some((e) => e.path === 'id' && /expected integer/.test(e.message))).toBe(true);
  });

  it('rejects out-of-range numbers', () => {
    const r = validate({ id: 0, name: 'Alice' }, doc, 'User');
    expect(r.errors.some((e) => e.path === 'id' && /below minimum/.test(e.message))).toBe(true);
  });

  it('rejects strings outside length bounds', () => {
    const r = validate({ id: 1, name: '' }, doc, 'User');
    expect(r.errors.some((e) => e.path === 'name' && /shorter than minLength/.test(e.message))).toBe(true);
  });

  it('rejects pattern mismatch', () => {
    const r = validate({ id: 1, name: 'A', email: 'no-at-sign' }, doc, 'User');
    expect(r.errors.some((e) => e.path === 'email' && /pattern/.test(e.message))).toBe(true);
  });

  it('rejects values outside enum', () => {
    const r = validate({ id: 1, name: 'A', role: 'superuser' }, doc, 'User');
    expect(r.errors.some((e) => e.path === 'role' && /not in enum/.test(e.message))).toBe(true);
  });

  it('rejects additional properties', () => {
    const r = validate({ id: 1, name: 'A', extra: true }, doc, 'User');
    expect(r.errors.some((e) => e.path === 'extra' && /additional/.test(e.message))).toBe(true);
  });

  it('reports unknown model', () => {
    const r = validate({}, doc, 'Nope');
    expect(r.valid).toBe(false);
    expect(r.errors[0]?.message).toMatch(/unknown model/);
  });
});
