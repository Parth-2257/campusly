import * as Sentry from '@sentry/node';
import { logger } from './logger.js';

let sentryEnabled = false;

const SCRUBBED_EVENT_KEYS = new Set([
  'password',
  'passwordHash',
  'token',
  'accessToken',
  'refreshToken',
  'authorization',
  'cookie',
  'diagnosis',
  'prescription',
  'studentNote',
  'authorId',
  'submitterId',
]);

function scrubObject(value: unknown): unknown {
  if (!value || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(scrubObject);

  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (SCRUBBED_EVENT_KEYS.has(key)) {
      out[key] = '[REDACTED]';
    } else {
      out[key] = scrubObject(val);
    }
  }
  return out;
}

export function initSentry(): boolean {
  const dsn = process.env.SENTRY_DSN?.trim();
  if (!dsn || process.env.NODE_ENV === 'test' || process.env.VITEST) {
    sentryEnabled = false;
    return false;
  }

  if (sentryEnabled) return true;

  const sampleRate = Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? 0.1);

  Sentry.init({
    dsn,
    environment: process.env.NODE_ENV || 'development',
    tracesSampleRate: Number.isFinite(sampleRate) ? sampleRate : 0.1,
    beforeSend(event) {
      if (event.request?.headers) {
        delete event.request.headers.authorization;
        delete event.request.headers.cookie;
      }
      if (event.request?.data) {
        event.request.data = scrubObject(event.request.data);
      }
      if (event.extra) {
        event.extra = scrubObject(event.extra) as Record<string, unknown>;
      }
      return event;
    },
  });

  sentryEnabled = true;
  logger.info('Sentry error tracking initialized');
  return true;
}

export function isSentryEnabled(): boolean {
  return sentryEnabled;
}

export function captureException(err: unknown, context?: Record<string, unknown>): void {
  if (!sentryEnabled) return;
  Sentry.withScope((scope) => {
    if (context) {
      scope.setExtras(scrubObject(context) as Record<string, unknown>);
    }
    Sentry.captureException(err);
  });
}

export async function flushSentry(timeoutMs = 2000): Promise<void> {
  if (!sentryEnabled) return;
  await Sentry.close(timeoutMs);
}
