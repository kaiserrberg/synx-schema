# synx-schema

> One schema. Four languages. Zero drift.
> Define your data shapes once in [SYNX](https://synx.aperturesyndicate.com/), generate **TypeScript** types, **JSON Schema**, **Pydantic** models, and **Rust serde** structs — plus runtime validation.

[**APERTURESyndicate**](https://aperturesyndicate.com/) · [**SYNX format**](https://synx.aperturesyndicate.com/) · [GitHub](https://github.com/APERTURESyndicate/synx-format)

```bash
npm install -D synx-schema
```

---

## The problem

You have a `User` shape. It lives in:

- a TypeScript `interface` in your frontend
- a Pydantic `BaseModel` in your Python service
- a Rust `struct` in your worker
- a JSON Schema in your API gateway

Every time the shape changes, four edits. They drift. Nobody trusts any of them.

---

## The fix

Write the shape once, in `.synx`:

```synx
!active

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
    required true
    pattern ^[^@]+@[^@]+\.[^@]+$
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
```

Generate everything:

```bash
synx-schema gen all schemas.synx -o ./generated
```

You get:

| File | Used by |
|---|---|
| `generated/schema.ts` | TS frontend / Node backend |
| `generated/schema.json` | OpenAPI / API gateway / contract tests |
| `generated/schema.py` | Pydantic v2 (FastAPI, etc.) |
| `generated/schema.rs` | Rust (axum, tokio, anything serde) |

---

## What gets generated

### TypeScript

```ts
export interface User {
  /** min: 1 */
  id: number;
  /** minLength: 1, maxLength: 100 */
  name: string;
  /** pattern: ^[^@]+@[^@]+\.[^@]+$ */
  email: string;
  role?: "admin" | "user" | "guest";
  posts?: Post[];
}
```

### JSON Schema (Draft-07)

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "definitions": {
    "User": {
      "type": "object",
      "properties": {
        "id":    { "type": "integer", "minimum": 1 },
        "name":  { "type": "string", "minLength": 1, "maxLength": 100 },
        "email": { "type": "string", "pattern": "^[^@]+@[^@]+\\.[^@]+$" },
        "role":  { "type": "string", "enum": ["admin","user","guest"] },
        "posts": { "type": "array", "items": { "$ref": "#/definitions/Post" } }
      },
      "required": ["id","name","email"],
      "additionalProperties": false
    }
  }
}
```

### Pydantic v2

```python
from __future__ import annotations
from typing import List, Literal, Optional
from pydantic import BaseModel, Field

class User(BaseModel):
    id: int = Field(..., ge=1)
    name: str = Field(..., min_length=1, max_length=100)
    email: str = Field(..., pattern=r"^[^@]+@[^@]+\.[^@]+$")
    role: Optional[Literal["admin", "user", "guest"]] = None
    posts: Optional[List[Post]] = None
```

### Rust serde

```rust
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum UserRole {
    #[serde(rename = "admin")]    Admin,
    #[serde(rename = "user")]     User,
    #[serde(rename = "guest")]    Guest,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct User {
    pub id: i64,
    pub name: String,
    pub email: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub role: Option<UserRole>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub posts: Option<Vec<Post>>,
}
```

---

## Runtime validation

Codegen alone doesn't help if a webhook sends bad data. `synx-schema validate` runtime-checks JSON against the same source of truth:

```bash
$ synx-schema validate user.json --schema schemas.synx --model User
```

Valid:
```text
synx-schema validate: OK — user.json matches User
```

Invalid:
```text
synx-schema validate: FAIL — 6 error(s):
  id: value below minimum (-1 < 1)
  name: string shorter than minLength (0 < 1)
  email: string does not match pattern /^[^@]+@[^@]+\.[^@]+$/
  age: value above maximum (200 > 150)
  role: value "superuser" not in enum [admin, user, guest]
  extra: unexpected additional property
```

Or programmatically, in Node:

```ts
import { parseSchemaFromFile, genJsonSchema, validate } from 'synx-schema';

const doc = genJsonSchema(parseSchemaFromFile('schemas.synx'));
const result = validate(incomingPayload, doc, 'User');
if (!result.valid) {
  console.error(result.errors); // [{ path: 'email', message: '...' }, ...]
}
```

The validator is hand-rolled — no `ajv`, no peer dependency. Covers everything synx-schema emits: `type`, `required`, `min`/`max`, `minLength`/`maxLength`, `pattern`, `enum`, `$ref`, nested objects, arrays.

---

## Schema syntax

### Field types

| `type` | TS | JSON Schema | Pydantic | Rust |
|---|---|---|---|---|
| `string` | `string` | `string` | `str` | `String` |
| `int` | `number` | `integer` | `int` | `i64` |
| `float` | `number` | `number` | `float` | `f64` |
| `bool` | `boolean` | `boolean` | `bool` | `bool` |
| `enum` (with `values`) | union of literals | `enum` | `Literal[...]` | named `enum` |
| `ref` (with `of`) | model name | `$ref` | model name | model name |
| `array` (with `of`) | `T[]` | `{type:"array", items}` | `List[T]` | `Vec<T>` |

### Constraints

| Field | Applies to | Effect |
|---|---|---|
| `required true` | any | field must be present |
| `min`, `max` | int, float | numeric range |
| `minLength`, `maxLength` | string | string length range |
| `pattern` | string | regex |
| `format` | string | passes through to JSON Schema `format` |
| `description` | any | docstring / comment |

### Enum values — three styles

```synx
values [admin, user, guest]      # bracketed, bare words
values admin|user|guest          # pipe-separated
values admin, user, guest        # comma-separated
```

---

## CLI reference

| Command | Purpose |
|---|---|
| `synx-schema gen ts <file>` | TypeScript types (stdout or `-o`) |
| `synx-schema gen json <file>` | JSON Schema (Draft-07) |
| `synx-schema gen py <file>` | Pydantic v2 module |
| `synx-schema gen rs <file>` | Rust serde module |
| `synx-schema gen all <file>` | All four, into `-o <dir>` |
| `synx-schema validate <data.json>` | Runtime check, with `--schema` and `--model` |

`gen` writes to stdout by default — pipe it: `synx-schema gen ts schemas.synx > types.ts`. Use `-o <path>` to write directly.

---

## Programmatic API

```ts
import {
  parseSchemaFromFile,
  parseSchemaFromText,
  genTypeScript,
  genJsonSchema,
  genPython,
  genRust,
  validate,
  type SchemaFile,
  type ValidationResult,
} from 'synx-schema';

const schema = parseSchemaFromFile('schemas.synx');

const ts   = genTypeScript(schema);   // string
const json = genJsonSchema(schema);   // JsonSchemaDocument
const py   = genPython(schema);       // string
const rs   = genRust(schema);         // string

const result: ValidationResult = validate(payload, json, 'User');
```

---

## Roadmap

- Watch mode (`synx-schema gen ts -w schemas.synx`)
- More targets — Go structs, Kotlin data classes, C# records
- Deeper validation — `additionalProperties: true` toggle, custom formats
- Generate from existing TS / Python / Rust ↔ reverse direction
- IDE LSP for `.synx` schema authoring

---

## License

MIT
