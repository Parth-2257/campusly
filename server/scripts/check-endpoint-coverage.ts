import 'dotenv/config';
import { createApp } from '../src/app.js';

interface RouteEntry {
  method: string;
  path: string;
  hasAuth: boolean;
}

/**
 * Explicit allow-list of intentionally public endpoints (no `authenticate` middleware).
 * Any route without auth middleware that is NOT in this list will fail the coverage check.
 */
const PUBLIC_ROUTES_ALLOWLIST = new Set<string>([
  'GET /health',
  'GET /ready',
  // Protected by protectMetricsEndpoint (bearer METRICS_TOKEN or internal/loopback IP only)
  'GET /metrics',
  'POST /api/v1/auth/login',
  'POST /api/v1/users/session',
  'GET /api/v1/feedback/track/:trackingCode',
  'GET /api/v1/health/certificates/verify',
  'GET /api/v1/health/emergency-contacts',
  'GET /api/v1/idcard/verify',
  'POST /api/v1/outpass/parent-confirm',
]);

function extractMountPath(regexp: RegExp): string {
  const src = regexp.source;
  if (src === '^\\/?$' || src === '^\\/?(?=\\/|$)') return '';
  const cleaned = src
    .replace(/^\^\\\//, '/')
    .replace(/\\\/\?\(\?=\\\/\|\$\)$/, '')
    .replace(/\(\?=\\\/\|\$\)$/, '')
    .replace(/\\\//g, '/');
  return cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
}

interface ExpressLayer {
  name?: string;
  regexp?: RegExp;
  route?: {
    path: string | string[];
    methods: Record<string, boolean>;
    stack: Array<{ name?: string; handle?: { name?: string } }>;
  };
  handle?: {
    name?: string;
    stack?: ExpressLayer[];
  };
}

function isAuthMiddleware(layer: { name?: string; handle?: { name?: string } }): boolean {
  const fnName = layer.handle?.name || layer.name || '';
  return fnName === 'authenticate';
}

function collectRoutes(
  stack: ExpressLayer[],
  prefix: string,
  inheritedAuth: boolean,
  out: RouteEntry[],
): void {
  let routerLevelAuth = inheritedAuth;

  for (const layer of stack) {
    if (isAuthMiddleware(layer)) {
      routerLevelAuth = true;
      continue;
    }

    if (layer.route) {
      const routePaths = Array.isArray(layer.route.path) ? layer.route.path : [layer.route.path];
      const routeHasAuth = routerLevelAuth || layer.route.stack.some((s) => isAuthMiddleware(s));
      const methods = Object.keys(layer.route.methods)
        .filter((m) => layer.route!.methods[m])
        .map((m) => m.toUpperCase());

      for (const rp of routePaths) {
        const fullPath = `${prefix}${rp === '/' ? '' : rp}` || '/';
        for (const method of methods) {
          out.push({ method, path: fullPath, hasAuth: routeHasAuth });
        }
      }
    } else if (layer.name === 'router' && layer.handle?.stack) {
      const mount = layer.regexp ? extractMountPath(layer.regexp) : '';
      collectRoutes(layer.handle.stack, `${prefix}${mount}`, routerLevelAuth, out);
    }
  }
}

function main() {
  process.env.NODE_ENV ||= 'test';
  const app = createApp();
  const routerStack = (app as unknown as { _router?: { stack: ExpressLayer[] } })._router?.stack;
  if (!routerStack) {
    console.error('Could not inspect Express router stack.');
    process.exit(1);
  }

  const routes: RouteEntry[] = [];
  collectRoutes(routerStack, '', false, routes);

  // Deduplicate by method + path
  const uniqueMap = new Map<string, RouteEntry>();
  for (const r of routes) {
    const key = `${r.method} ${r.path}`;
    const existing = uniqueMap.get(key);
    if (!existing || r.hasAuth) {
      uniqueMap.set(key, r);
    }
  }

  const allRoutes = Array.from(uniqueMap.values()).sort((a, b) =>
    `${a.path} ${a.method}`.localeCompare(`${b.path} ${b.method}`),
  );

  const unauthenticated = allRoutes.filter((r) => !r.hasAuth);
  const violations = unauthenticated.filter(
    (r) => !PUBLIC_ROUTES_ALLOWLIST.has(`${r.method} ${r.path}`),
  );

  console.log(`[endpoint-coverage] Total registered endpoints: ${allRoutes.length}`);
  console.log(
    `[endpoint-coverage] Authenticated: ${allRoutes.length - unauthenticated.length}, Public (allow-listed): ${unauthenticated.length - violations.length}`,
  );

  if (violations.length > 0) {
    console.error(
      '\n[endpoint-coverage] FAIL: Routes missing `authenticate` middleware and not in allow-list:',
    );
    for (const v of violations) {
      console.error(`  - ${v.method} ${v.path}`);
    }
    process.exit(1);
  }

  console.log('[endpoint-coverage] PASS: All non-public endpoints enforce authentication.');
}

main();
