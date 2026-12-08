import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const synxFormatEntry = fileURLToPath(
  new URL('./node_modules/@aperturesyndicate/synx-format/dist/index.js', import.meta.url),
);

export default defineConfig({
  resolve: {
    alias: {
      '@aperturesyndicate/synx-format': synxFormatEntry,
    },
  },
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
    pool: 'forks',
  },
});
