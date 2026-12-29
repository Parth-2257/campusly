import 'dotenv/config';
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getTestDatabaseUrl } from '../src/test/dbGuard.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverDir = path.resolve(__dirname, '..');

function main() {
  const testDbUrl = getTestDatabaseUrl();
  const safeDisplay = testDbUrl.replace(/:[^:@]+@/, ':***@');
  console.log(`[test-db] Resetting and seeding test database: ${safeDisplay}`);

  const env = {
    ...process.env,
    DATABASE_URL: testDbUrl,
    NODE_ENV: 'test',
  };

  execSync('npx prisma migrate reset --force --skip-seed', {
    cwd: serverDir,
    env,
    stdio: 'inherit',
  });

  execSync('npx prisma db seed', {
    cwd: serverDir,
    env,
    stdio: 'inherit',
  });

  console.log('[test-db] Test database migrated and seeded successfully.');
}

main();
