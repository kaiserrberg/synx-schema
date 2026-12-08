import { genCmd } from './gen.js';
import { validateCmd } from './validate.js';

const VERSION = '0.1.0';

const HELP = `synx-schema ${VERSION} — generate types and validate against a SYNX schema

Usage:
  synx-schema <command> [options]

Commands:
  gen <target> <file>        Generate code from .synx schema
                             Targets: ts | json | py | rs | all
  validate <data.json>       Runtime-check JSON data against a model
        --schema <file>      Schema file (.synx)
        --model <Name>       Model name to validate against

Options:
  -o, --out <path>           Output file (or directory for "gen all")
  -h, --help
  -v, --version

Examples:
  synx-schema gen ts schemas.synx -o types.ts
  synx-schema gen json schemas.synx > schema.json
  synx-schema gen all schemas.synx -o ./generated
  synx-schema validate user.json --schema schemas.synx --model User
`;

export async function main(argv: string[]): Promise<number> {
  const [cmd, ...rest] = argv;

  if (!cmd || cmd === '-h' || cmd === '--help' || cmd === 'help') {
    process.stdout.write(HELP);
    return 0;
  }
  if (cmd === '-v' || cmd === '--version') {
    process.stdout.write(`${VERSION}\n`);
    return 0;
  }

  switch (cmd) {
    case 'gen': return genCmd(rest);
    case 'validate': return validateCmd(rest);
    default:
      console.error(`synx-schema: unknown command "${cmd}". Run "synx-schema --help".`);
      return 2;
  }
}
