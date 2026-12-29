import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { Counter, Gauge, Histogram, Registry, collectDefaultMetrics } from 'prom-client';
import { AppError } from '../utils/AppError.js';

export const metricsRegistry = new Registry();

let defaultMetricsInitialized = false;

export function ensureMetricsInitialized(): void {
  if (defaultMetricsInitialized) return;
  defaultMetricsInitialized = true;
  collectDefaultMetrics({
    register: metricsRegistry,
    prefix: 'campusly_',
  });
}

export const httpRequestsTotal = new Counter({
  name: 'campusly_http_requests_total',
  help: 'Total count of HTTP requests',
  labelNames: ['method', 'route', 'status_code'] as const,
  registers: [metricsRegistry],
});

export const httpRequestDurationSeconds = new Histogram({
  name: 'campusly_http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route', 'status_code'] as const,
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [metricsRegistry],
});

export const activeWebsocketConnections = new Gauge({
  name: 'campusly_active_websocket_connections',
  help: 'Current number of active Socket.IO connections',
  registers: [metricsRegistry],
});

export const cronJobRunsTotal = new Counter({
  name: 'campusly_cron_job_runs_total',
  help: 'Total scheduled job executions by job name and outcome',
  labelNames: ['job', 'status'] as const,
  registers: [metricsRegistry],
});

function isPrivateOrLoopbackIp(rawIp: string | undefined): boolean {
  if (!rawIp) return false;
  const ip = rawIp.replace(/^::ffff:/, '').trim();
  if (ip === '127.0.0.1' || ip === '::1' || ip === 'localhost') return true;
  if (ip.startsWith('10.') || ip.startsWith('192.168.')) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)) return true;
  if (ip.startsWith('fc') || ip.startsWith('fd') || ip.startsWith('fe80:')) return true;
  return false;
}

function timingSafeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Protects /metrics so it is only accessible via METRICS_TOKEN bearer auth
 * or from internal/loopback networks when METRICS_ALLOW_INTERNAL=true.
 */
export function protectMetricsEndpoint(req: Request, _res: Response, next: NextFunction): void {
  const configuredToken = process.env.METRICS_TOKEN?.trim();
  const authHeader = req.headers.authorization;
  const bearerToken =
    typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : undefined;

  if (configuredToken) {
    if (bearerToken && timingSafeEquals(bearerToken, configuredToken)) {
      next();
      return;
    }
    next(new AppError('Valid metrics bearer token required', 401, 'UNAUTHORIZED'));
    return;
  }

  const allowInternal = process.env.METRICS_ALLOW_INTERNAL !== 'false';
  const clientIp = req.socket.remoteAddress || req.ip;
  const hasProxyForward = Boolean(req.headers['x-forwarded-for']);
  if (allowInternal && !hasProxyForward && isPrivateOrLoopbackIp(clientIp)) {
    next();
    return;
  }

  next(new AppError('Metrics endpoint is restricted to internal scrapers', 403, 'FORBIDDEN'));
}

export async function metricsHandler(_req: Request, res: Response): Promise<void> {
  ensureMetricsInitialized();
  res.setHeader('Content-Type', metricsRegistry.contentType);
  res.setHeader('Cache-Control', 'no-store');
  res.end(await metricsRegistry.metrics());
}
