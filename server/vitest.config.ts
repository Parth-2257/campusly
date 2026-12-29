import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/modules/**/*.test.ts'],
    exclude: ['src/test/**'],
  },
});
