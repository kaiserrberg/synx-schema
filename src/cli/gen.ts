import { parseArgs } from 'node:util';
import { existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { parseSchemaFromFile } from '../lib/parse.js';
import { genJsonSchema } from '../lib/gen-json.js';
import { genTypeScript } from '../lib/gen-ts.js';
import { genPython } from '../lib/gen-py.js';
import { genRust } from '../lib/gen-rs.js';

const TARGETS = ['ts', 'json', 'py', 'rs', 'all'] as const;
type Target = typeof TARGETS[number];

const ALL_FILENAMES = {
  ts: 'schema.ts',
  json: 'schema.json',
  py: 'schema.py',
  rs: 'schema.rs',
} as const;

export function genCmd(argv: string[]): number {
  const target = argv[0];
  if (!target || !TARGETS.includes(target as Target)) {
    console.error(`synx-schema gen: missing target. Usage: synx-schema gen <ts|json|py|rs|all> <file> [--out <path>]`);
    return 2;
  }
  const rest = argv.slice(1);
  const { values, positionals } = parseArgs({
    args: rest,
    options: {
      out: { type: 'string', short: 'o' },
    },
    strict: true,
    allowPositionals: true,
  });
  const input = positionals[0];
  if (!input) {
    console.error(`synx-schema gen ${target}: missing input file`);
    return 2;
  }
  const inputPath = resolve(input);
  if (!existsSync(inputPath)) {
    console.error(`synx-schema gen: file not found: ${inputPath}`);
    return 1;
  }

  let schema;
  try {
    schema = parseSchemaFromFile(inputPath);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`synx-schema gen: parse failed — ${msg}`);
    return 1;
  }

  if (target === 'all') {
    const outDir = resolve(values.out ?? '.');
    mkdirSync(outDir, { recursive: true });
    write(join(outDir, ALL_FILENAMES.ts), genTypeScript(schema));
    write(join(outDir, ALL_FILENAMES.json), JSON.stringify(genJsonSchema(schema), null, 2) + '\n');
    write(join(outDir, ALL_FILENAMES.py), genPython(schema));
    write(join(outDir, ALL_FILENAMES.rs), genRust(schema));
    console.log(`synx-schema gen all: wrote 4 files to ${outDir}`);
    return 0;
  }

  const t = target as Exclude<Target, 'all'>;
  const outPath = values.out ? resolve(values.out) : undefined;
  const text = renderTarget(t, schema);

  if (outPath) {
    mkdirSync(dirname(outPath), { recursive: true });
    write(outPath, text);
    console.log(`synx-schema gen ${t}: wrote ${outPath}`);
  } else {
    process.stdout.write(text);
  }
  return 0;
}

function renderTarget(target: Exclude<Target, 'all'>, schema: ReturnType<typeof parseSchemaFromFile>): string {
  switch (target) {
    case 'ts': return genTypeScript(schema);
    case 'json': return JSON.stringify(genJsonSchema(schema), null, 2) + '\n';
    case 'py': return genPython(schema);
    case 'rs': return genRust(schema);
  }
}

function write(path: string, content: string): void {
  writeFileSync(path, content, 'utf-8');
}

