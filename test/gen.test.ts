import { describe, it, expect } from 'vitest';
import { parseSchemaFromText } from '../src/lib/parse.js';
import { genJsonSchema } from '../src/lib/gen-json.js';
import { genTypeScript } from '../src/lib/gen-ts.js';
import { genPython } from '../src/lib/gen-py.js';
import { genRust } from '../src/lib/gen-rs.js';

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
  posts
    type array
    of Post

Post
  id
    type int
    required true
  title
    type string
    required true
  authorId
    type ref
    of User
    required true
  tags
    type array
    of string
`;

const schema = parseSchemaFromText(SCHEMA);

describe('genJsonSchema', () => {
  const doc = genJsonSchema(schema);

  it('emits a draft-07 envelope with definitions', () => {
    expect(doc.$schema).toContain('draft-07');
    expect(Object.keys(doc.definitions).sort()).toEqual(['Post', 'User']);
  });

  it('emits constraints on number/string properties', () => {
    const user = doc.definitions.User!;
    expect(user.properties.id).toMatchObject({ type: 'integer', minimum: 1 });
    expect(user.properties.name).toMatchObject({ type: 'string', minLength: 1, maxLength: 100 });
    expect(user.properties.email).toMatchObject({ type: 'string', pattern: '^[^@]+@[^@]+$' });
  });

  it('emits enum as { type: string, enum: [...] }', () => {
    expect(doc.definitions.User!.properties.role).toMatchObject({
      type: 'string',
      enum: ['admin', 'user', 'guest'],
    });
  });

  it('emits ref via $ref', () => {
    expect(doc.definitions.Post!.properties.authorId).toMatchObject({
      $ref: '#/definitions/User',
    });
  });

  it('emits array<X> as { type: array, items: X }', () => {
    expect(doc.definitions.User!.properties.posts).toMatchObject({
      type: 'array',
      items: { $ref: '#/definitions/Post' },
    });
    expect(doc.definitions.Post!.properties.tags).toMatchObject({
      type: 'array',
      items: { type: 'string' },
    });
  });

  it('lists required fields', () => {
    expect(doc.definitions.User!.required).toEqual(['id', 'name']);
    expect(doc.definitions.Post!.required).toEqual(['id', 'title', 'authorId']);
  });
});

describe('genTypeScript', () => {
  const out = genTypeScript(schema);

  it('emits an interface per model', () => {
    expect(out).toContain('export interface User {');
    expect(out).toContain('export interface Post {');
  });

  it('marks optional fields with ?', () => {
    expect(out).toMatch(/email\?: string;/);
    expect(out).toMatch(/age\?: number;/);
  });

  it('emits enum as a union of string literals', () => {
    expect(out).toContain('"admin" | "user" | "guest"');
  });

  it('emits arrays with []', () => {
    expect(out).toContain('posts?: Post[];');
    expect(out).toContain('tags?: string[];');
  });

  it('uses ref model name as type', () => {
    expect(out).toMatch(/authorId: User;/);
  });
});

describe('genPython', () => {
  const out = genPython(schema);

  it('imports from typing and pydantic', () => {
    expect(out).toMatch(/from typing import .*Optional/);
    expect(out).toMatch(/from pydantic import .*BaseModel/);
  });

  it('emits class per model with BaseModel', () => {
    expect(out).toContain('class User(BaseModel):');
    expect(out).toContain('class Post(BaseModel):');
  });

  it('uses Literal for enums', () => {
    expect(out).toContain('Literal["admin", "user", "guest"]');
  });

  it('uses Optional for non-required fields', () => {
    expect(out).toMatch(/email: Optional\[str\]/);
  });

  it('emits Field constraints', () => {
    expect(out).toMatch(/name: str = Field\(\.\.\., min_length=1, max_length=100\)/);
    expect(out).toMatch(/age: Optional\[int\] = Field\(None, ge=0, le=150\)/);
  });

  it('quotes forward refs in arrays', () => {
    expect(out).toMatch(/posts: Optional\[List\[Post\]\]/);
  });
});

describe('genRust', () => {
  const out = genRust(schema);

  it('imports serde traits', () => {
    expect(out).toContain('use serde::{Deserialize, Serialize};');
  });

  it('emits a struct per model with serde derives', () => {
    expect(out).toContain('pub struct User {');
    expect(out).toContain('pub struct Post {');
    expect(out).toMatch(/#\[derive\(Debug, Clone, Serialize, Deserialize\)\]/);
  });

  it('emits a named enum for enum fields', () => {
    expect(out).toContain('pub enum UserRole {');
    expect(out).toMatch(/#\[serde\(rename = "admin"\)\]/);
    expect(out).toContain('Admin,');
  });

  it('uses Option for non-required fields with skip_serializing_if', () => {
    expect(out).toMatch(/pub email: Option<String>/);
    expect(out).toMatch(/skip_serializing_if = "Option::is_none"/);
  });

  it('uses snake_case for field names', () => {
    expect(out).toMatch(/pub author_id: User/);
  });

  it('uses Vec for arrays', () => {
    expect(out).toMatch(/pub posts: Option<Vec<Post>>/);
    expect(out).toMatch(/pub tags: Option<Vec<String>>/);
  });
});
