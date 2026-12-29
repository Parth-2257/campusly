import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { pinoHttp } from 'pino-http';
import { logger } from '../config/logger.js';
import { httpRequestDurationSeconds, httpRequestsTotal } from '../config/metrics.js';

const SAFE_REQUEST_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;

function resolveRequestId(req: Request): string {
  const incoming = req.headers['x-request-id'];
  if (typeof incoming === 'string' && SAFE_REQUEST_ID_RE.test(incoming.trim())) {
    return incoming.trim();
  }
  return crypto.randomUUID();
}

function normalizeRouteLabel(req: Request): string {
  const routePath =
    typeof req.route?.path === 'string' ? req.route.path : req.path || req.originalUrl;
  const base = req.baseUrl || '';
  const combined = `${base}${routePath === '/' ? '' : routePath}` || '/';
  // Collapse UUIDs or CUIDs in unmatched routes to keep metric cardinality bounded
  return combined
    .replace(/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '/:id')
    .replace(/\/c[a-z0-9]{20,}/gi, '/:id');
}

const httpPinoMiddleware = pinoHttp({
  logger,
  genReqId: (req) => resolveRequestId(req as Request),
  customProps: (req) => ({
    requestId: (req as Request).id,
  }),
  customLogLevel: (req, res, err) => {
    const url = req.url || '';
    if (url === '/health' || url === '/ready' || url === '/metrics') {
      return 'debug';
    }
    if (err || res.statusCode >= 500) return 'error';
    if (res.statusCode >= 400) return 'warn';
    return 'info';
  },
  serializers: {
    req(req) {
      return {
        id: req.id,
        method: req.method,
        url: req.url,
        remoteAddress: req.remoteAddress,
      };
    },
    res(res) {
      return {
        statusCode: res.statusCode,
      };
    },
  },
});

export function requestLoggerMiddleware(req: Request, res: Response, next: NextFunction): void {
  const requestId = resolveRequestId(req);
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  const startedAt = process.hrtime.bigint();
  res.on('finish', () => {
    const elapsedSeconds = Number(process.hrtime.bigint() - startedAt) / 1e9;
    const labels = {
      method: req.method,
      route: normalizeRouteLabel(req),
      status_code: String(res.statusCode),
    };
    httpRequestsTotal.inc(labels);
    httpRequestDurationSeconds.observe(labels, elapsedSeconds);
  });

  httpPinoMiddleware(req, res, next);
}
