export const DEFAULT_TEST_DATABASE_URL =
  'postgresql://campusly:change_me_local_dev@localhost:5432/campusly_test?schema=public';

const FORBIDDEN_DB_NAMES = new Set([
  'campusly_db',
  'postgres',
  'template0',
  'template1',
  'prod',
  'production',
  'staging',
  'main',
]);

const ALLOWED_LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', 'postgres', 'postgres-test']);

export function assertSafeTestDatabaseUrl(rawUrl: string): string {
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'Refusing to run destructive test database operations when NODE_ENV=production',
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`Invalid TEST_DATABASE_URL: ${rawUrl}`);
  }

  if (parsed.protocol !== 'postgresql:' && parsed.protocol !== 'postgres:') {
    throw new Error(`Unsupported protocol in TEST_DATABASE_URL: ${parsed.protocol}`);
  }

  const dbName = parsed.pathname.replace(/^\//, '').trim();
  if (!dbName || FORBIDDEN_DB_NAMES.has(dbName.toLowerCase())) {
    throw new Error(
      `Refusing destructive reset against protected or empty database name "${dbName}". Use a dedicated *_test database.`,
    );
  }

  if (!/(_test|-test)$/i.test(dbName)) {
    throw new Error(
      `Refusing destructive reset against "${dbName}": test database name must end with "_test" or "-test".`,
    );
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_LOCAL_HOSTS.has(host) && process.env.ALLOW_REMOTE_TEST_DB !== 'true') {
    throw new Error(
      `Refusing destructive reset against non-local host "${host}". Set ALLOW_REMOTE_TEST_DB=true only if intentional.`,
    );
  }

  return rawUrl;
}

export function getTestDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL || DEFAULT_TEST_DATABASE_URL;
  return assertSafeTestDatabaseUrl(url);
}
