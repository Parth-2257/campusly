import { defineConfig, devices } from '@playwright/test';

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ||
  'postgresql://campusly:change_me_local_dev@localhost:5432/campusly_test?schema=public';

const API_PORT = 4009;
const CLIENT_PORT = 5179;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  timeout: 45_000,
  expect: {
    timeout: 10_000,
  },
  reporter: process.env.CI
    ? [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }]]
    : [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }]],
  use: {
    baseURL: `http://localhost:${CLIENT_PORT}`,
    headless: true,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      command: 'npx tsx src/index.ts',
      cwd: './server',
      url: `http://127.0.0.1:${API_PORT}/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        ...process.env,
        NODE_ENV: 'test',
        PORT: String(API_PORT),
        CLIENT_URL: `http://localhost:${CLIENT_PORT}`,
        DATABASE_URL: TEST_DATABASE_URL,
        JWT_ACCESS_SECRET:
          process.env.JWT_ACCESS_SECRET || 'test_access_secret_at_least_32_characters_long',
        JWT_REFRESH_SECRET:
          process.env.JWT_REFRESH_SECRET || 'test_refresh_secret_at_least_32_characters_long',
        ID_CARD_TOKEN_SECRET:
          process.env.ID_CARD_TOKEN_SECRET || 'test_id_card_secret_at_least_32_characters_long',
        FEE_MOCK_PAYMENT_SECRET:
          process.env.FEE_MOCK_PAYMENT_SECRET || 'test_fee_mock_payment_secret_32_chars',
      },
    },
    {
      command: `npx vite --host 127.0.0.1 --port ${CLIENT_PORT} --strictPort`,
      cwd: './client',
      url: `http://127.0.0.1:${CLIENT_PORT}`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        ...process.env,
        VITE_API_URL: `http://localhost:${API_PORT}/api/v1`,
        VITE_SOCKET_URL: `http://localhost:${API_PORT}`,
      },
    },
  ],
});
