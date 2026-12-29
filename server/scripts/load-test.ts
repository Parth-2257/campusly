import 'dotenv/config';
import http from 'node:http';
import autocannon from 'autocannon';
import { createApp } from '../src/app.js';
import { getTestDatabaseUrl } from '../src/test/dbGuard.js';

/**
 * Light load-test smoke profile for CI and local verification.
 *
 * Documented Thresholds (smoke profile):
 * - Errors / timeouts: 0
 * - Non-2xx responses: 0
 * - p95 latency: < 500ms on local/CI single-node Postgres
 * - Minimum throughput: > 20 req/sec per endpoint
 */
const THRESHOLDS = {
  maxP95Ms: 500,
  minReqPerSec: 20,
  maxNon2xx: 0,
  maxErrors: 0,
};

async function runAutocannon(opts: autocannon.Options): Promise<autocannon.Result> {
  return new Promise((resolve, reject) => {
    const instance = autocannon(opts, (err, result) => {
      if (err) reject(err);
      else resolve(result);
    });
    autocannon.track(instance, { renderProgressBar: false, renderResultsTable: false });
  });
}

async function main() {
  process.env.DATABASE_URL = getTestDatabaseUrl();
  process.env.NODE_ENV = 'test';
  process.env.JWT_ACCESS_SECRET ||= 'test_access_secret_at_least_32_characters_long';
  process.env.JWT_REFRESH_SECRET ||= 'test_refresh_secret_at_least_32_characters_long';

  const app = createApp();
  const server = http.createServer(app);

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Failed to bind ephemeral port for load test');
  }
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    // Obtain a valid student token
    const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'aarav.patel@campusly.local',
        password: process.env.SEED_DEFAULT_PASSWORD || 'Campusly@123',
      }),
    });
    const loginJson = (await loginRes.json()) as { data?: { accessToken?: string } };
    const token = loginJson.data?.accessToken;
    if (!token) {
      throw new Error(`Load test login failed: ${JSON.stringify(loginJson)}`);
    }

    const targets: Array<{ name: string; opts: autocannon.Options }> = [
      {
        name: 'GET /health',
        opts: { url: `${baseUrl}/health`, connections: 5, duration: 3 },
      },
      {
        name: 'POST /api/v1/auth/login',
        opts: {
          url: `${baseUrl}/api/v1/auth/login`,
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: 'aarav.patel@campusly.local',
            password: process.env.SEED_DEFAULT_PASSWORD || 'Campusly@123',
          }),
          connections: 5,
          duration: 3,
        },
      },
      {
        name: 'GET /api/v1/dashboard/summary',
        opts: {
          url: `${baseUrl}/api/v1/dashboard/summary`,
          headers: { Authorization: `Bearer ${token}` },
          connections: 5,
          duration: 3,
        },
      },
      {
        name: 'GET /api/v1/timetable',
        opts: {
          url: `${baseUrl}/api/v1/timetable`,
          headers: { Authorization: `Bearer ${token}` },
          connections: 5,
          duration: 3,
        },
      },
      {
        name: 'GET /api/v1/notes',
        opts: {
          url: `${baseUrl}/api/v1/notes`,
          headers: { Authorization: `Bearer ${token}` },
          connections: 5,
          duration: 3,
        },
      },
    ];

    let failed = false;
    console.log('\n[load-test] Running smoke load profile (5 connections, 3s each)...');
    for (const target of targets) {
      const result = await runAutocannon(target.opts);
      const p95 = result.latency.p97_5 ?? result.latency.p99;
      const rps = result.requests.average;
      console.log(
        `  ${target.name.padEnd(32)} rps=${rps.toFixed(1)} p95~=${p95}ms errors=${result.errors} non2xx=${result.non2xx}`,
      );
      if (
        result.errors > THRESHOLDS.maxErrors ||
        result.non2xx > THRESHOLDS.maxNon2xx ||
        p95 > THRESHOLDS.maxP95Ms ||
        rps < THRESHOLDS.minReqPerSec
      ) {
        failed = true;
        console.error(`  [FAIL] ${target.name} violated smoke thresholds`);
      }
    }

    if (failed) {
      process.exitCode = 1;
    } else {
      console.log('[load-test] PASS: All endpoints met smoke thresholds.');
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

void main();
