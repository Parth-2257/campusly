import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/modules/**/*.test.ts', 'src/config/**/*.test.ts', 'src/utils/**/*.test.ts'],
    exclude: ['src/test/**'],
  },
});
