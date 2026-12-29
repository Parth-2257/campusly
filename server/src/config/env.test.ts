import { describe, expect, it } from 'vitest';
import { getRuntimeConfig, validateEnv } from './env.js';

describe('env validation and runtime config', () => {
  it('provides safe defaults in development and test', () => {
    const devConfig = getRuntimeConfig({ NODE_ENV: 'development' });
    expect(devConfig.isDevelopment).toBe(true);
    expect(devConfig.cookieFlags.secure).toBe(false);
    expect(devConfig.logLevel).toBe('debug');
    expect(devConfig.rateLimits.authMax).toBe(60);

    const testConfig = getRuntimeConfig({ NODE_ENV: 'test' });
    expect(testConfig.isTest).toBe(true);
    expect(testConfig.runCronJobs).toBe(false);
    expect(testConfig.logLevel).toBe('silent');
  });

  it('fails fast in production when required secrets or URLs are missing or placeholders', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://user:pass@db:5432/campusly_db',
        REDIS_URL: 'redis://redis:6379',
        CLIENT_URL: 'https://campusly.example.edu',
        JWT_ACCESS_SECRET: 'replace_with_32_plus_char_access_secret',
        JWT_REFRESH_SECRET: 'a'.repeat(32),
        ID_CARD_TOKEN_SECRET: 'b'.repeat(32),
        FEE_MOCK_PAYMENT_SECRET: 'c'.repeat(32),
      }),
    ).toThrow(/placeholder/i);

    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        CLIENT_URL: '*',
      }),
    ).toThrow(/DATABASE_URL|wildcard/i);
  });

  it('validates complete production configuration and applies secure flags', () => {
    const runtime = getRuntimeConfig({
      NODE_ENV: 'production',
      PORT: '4000',
      DATABASE_URL: 'postgresql://campusly:strong_secret@postgres:5432/campusly_db',
      REDIS_URL: 'redis://redis:6379',
      CLIENT_URL: 'https://campusly.example.edu',
      JWT_ACCESS_SECRET: 'a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6',
      JWT_REFRESH_SECRET: 'z9y8x7w6v5u4t3s2r1q0p9o8n7m6l5k4',
      ID_CARD_TOKEN_SECRET: 'id_card_secret_value_32_chars_min',
      FEE_MOCK_PAYMENT_SECRET: 'fee_mock_secret_value_32_chars_min',
    });

    expect(runtime.isProduction).toBe(true);
    expect(runtime.cookieFlags.secure).toBe(true);
    expect(runtime.cookieFlags.sameSite).toBe('strict');
    expect(runtime.logLevel).toBe('info');
    expect(runtime.rateLimits.authMax).toBe(20);
    expect(runtime.redisRequired).toBe(true);
  });
});
