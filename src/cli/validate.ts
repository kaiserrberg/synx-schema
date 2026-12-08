import { parseArgs } from 'node:util';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseSchemaFromFile } from '../lib/parse.js';
import { genJsonSchema } from '../lib/gen-json.js';
import { validate } from '../lib/validate.js';

export function validateCmd(argv: string[]): number {
  const { values, positionals } = parseArgs({
    args: argv,
    options: {
      schema: { type: 'string', short: 's' },
      model: { type: 'string', short: 'm' },
    },
    strict: true,
    allowPositionals: true,
  });

  const dataPath = positionals[0];
  if (!dataPath) {
    console.error('synx-schema validate: missing data file. Usage: synx-schema validate <data.json> --schema <file.synx> --model <Name>');
    return 2;
  }
  if (!values.schema) {
    console.error('synx-schema validate: missing --schema');
    return 2;
  }
  if (!values.model) {
    console.error('synx-schema validate: missing --model');
    return 2;
  }

  const dataAbs = resolve(dataPath);
  const schemaAbs = resolve(values.schema);
  if (!existsSync(dataAbs)) {
    console.error(`synx-schema validate: data file not found: ${dataAbs}`);
    return 1;
  }
  if (!existsSync(schemaAbs)) {
    console.error(`synx-schema validate: schema file not found: ${schemaAbs}`);
    return 1;
  }

  let data: unknown;
  try {
    data = JSON.parse(readFileSync(dataAbs, 'utf-8'));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`synx-schema validate: invalid JSON — ${msg}`);
    return 1;
  }

  let schema;
  try {
    schema = parseSchemaFromFile(schemaAbs);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`synx-schema validate: schema parse failed — ${msg}`);
    return 1;
  }

  const doc = genJsonSchema(schema);
  const result = validate(data, doc, values.model);

  if (result.valid) {
    console.log(`synx-schema validate: OK — ${dataAbs} matches ${values.model}`);
    return 0;
  }
  console.error(`synx-schema validate: FAIL — ${result.errors.length} error(s):`);
  for (const e of result.errors) {
    const where = e.path.length > 0 ? e.path : '(root)';
    console.error(`  ${where}: ${e.message}`);
  }
  return 1;
}
