import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/test/integration/**/*.test.ts', 'src/test/security/**/*.test.ts'],
    setupFiles: ['src/test/setup-integration.ts'],
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 30000,
  },
});
