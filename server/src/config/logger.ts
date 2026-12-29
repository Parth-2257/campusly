import pino from 'pino';

export const LOG_REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-metrics-token"]',
  'res.headers["set-cookie"]',
  'password',
  'passwordHash',
  'currentPassword',
  'newPassword',
  'token',
  'accessToken',
  'refreshToken',
  'secret',
  'apiKey',
  '*.password',
  '*.passwordHash',
  '*.currentPassword',
  '*.newPassword',
  '*.token',
  '*.accessToken',
  '*.refreshToken',
  '*.secret',
  '*.apiKey',
  // Health & counselling confidential fields
  '*.diagnosis',
  '*.prescription',
  '*.advice',
  '*.allergies',
  '*.chronicConditions',
  '*.medications',
  '*.bloodGroup',
  '*.symptomCategory',
  '*.studentNote',
  '*.reflection',
  '*.moodScore',
  '*.energyScore',
  '*.clinicalNotes',
  // Anonymous author identity fields
  '*.authorId',
  '*.submitterId',
  '*.anonymousAuthorId',
  'diagnosis',
  'prescription',
  'studentNote',
  'authorId',
  'submitterId',
];

function resolveLogLevel(): pino.LevelWithSilent {
  const explicit = process.env.LOG_LEVEL?.trim();
  if (
    explicit === 'fatal' ||
    explicit === 'error' ||
    explicit === 'warn' ||
    explicit === 'info' ||
    explicit === 'debug' ||
    explicit === 'trace' ||
    explicit === 'silent'
  ) {
    return explicit;
  }
  if (process.env.NODE_ENV === 'test' || process.env.VITEST) {
    return 'silent';
  }
  return process.env.NODE_ENV === 'production' ? 'info' : 'debug';
}

export const logger = pino({
  level: resolveLogLevel(),
  base: {
    service: 'campusly-server',
    env: process.env.NODE_ENV || 'development',
  },
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: {
    paths: LOG_REDACT_PATHS,
    censor: '[REDACTED]',
  },
  formatters: {
    level(label) {
      return { level: label };
    },
  },
});
