import { z } from 'zod';

const PLACEHOLDER_PREFIXES = ['replace_with_', 'change_me_in_prod'];

function isPlaceholder(val: string | undefined): boolean {
  if (!val) return false;
  const lower = val.trim().toLowerCase();
  return PLACEHOLDER_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

const optionalPositiveInt = (fallback: number) =>
  z.preprocess(
    (v) => (v === undefined || v === '' ? undefined : v),
    z.coerce.number().int().positive().default(fallback),
  );

const optionalNonNegativeNumber = (fallback: number) =>
  z.preprocess(
    (v) => (v === undefined || v === '' ? undefined : v),
    z.coerce.number().min(0).default(fallback),
  );

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: optionalPositiveInt(4000),
  CLIENT_URL: z.string().trim().default('http://localhost:5173'),
  DATABASE_URL: z.string().trim().optional(),
  TEST_DATABASE_URL: z.string().trim().optional(),
  REDIS_URL: z.string().trim().default('redis://localhost:6379'),
  REDIS_REQUIRED: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),

  // Auth & JWT
  JWT_ACCESS_SECRET: z.string().trim().optional(),
  JWT_REFRESH_SECRET: z.string().trim().optional(),
  JWT_ACCESS_EXPIRES_IN: z.string().trim().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().trim().default('7d'),
  SEED_DEFAULT_PASSWORD: z.string().optional(),

  // Observability & Error Tracking
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).optional(),
  SENTRY_DSN: z.string().trim().optional(),
  SENTRY_TRACES_SAMPLE_RATE: optionalNonNegativeNumber(0.1),
  METRICS_TOKEN: z.string().trim().optional(),
  METRICS_ALLOW_INTERNAL: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  ENABLE_SWAGGER_IN_PROD: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),

  // Rate limits
  RATE_LIMIT_GLOBAL_MAX: z.coerce.number().int().positive().optional(),
  RATE_LIMIT_AUTH_MAX: z.coerce.number().int().positive().optional(),
  ENABLE_RATE_LIMIT_IN_TEST: z.enum(['true', 'false']).optional(),
  ALLOW_REMOTE_TEST_DB: z.enum(['true', 'false']).optional(),

  // Scheduled jobs
  RUN_CRON_JOBS: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
  CRON_LOCK_TTL_MS: optionalPositiveInt(55_000),

  // Storage
  STORAGE_DRIVER: z.enum(['local', 's3', 'cloudinary']).optional(),
  MATERIAL_MAX_FILE_SIZE_MB: optionalPositiveInt(50),
  PEER_NOTE_MAX_FILE_SIZE_MB: optionalPositiveInt(15),
  CLOUDINARY_CLOUD_NAME: z.string().trim().optional(),
  CLOUDINARY_API_KEY: z.string().trim().optional(),
  CLOUDINARY_API_SECRET: z.string().trim().optional(),
  S3_ENDPOINT: z.string().trim().optional(),
  S3_REGION: z.string().trim().default('us-east-1'),
  S3_BUCKET: z.string().trim().optional(),
  S3_ACCESS_KEY_ID: z.string().trim().optional(),
  S3_SECRET_ACCESS_KEY: z.string().trim().optional(),
  S3_FORCE_PATH_STYLE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  S3_PUBLIC_URL: z.string().trim().optional(),

  // Email
  SMTP_HOST: z.string().trim().optional(),
  SMTP_PORT: optionalPositiveInt(587),
  SMTP_USER: z.string().trim().optional(),
  SMTP_PASS: z.string().trim().optional(),
  EMAIL_FROM: z.string().trim().default('noreply@campusly.local'),

  // Web Push
  VAPID_PUBLIC_KEY: z.string().trim().optional(),
  VAPID_PRIVATE_KEY: z.string().trim().optional(),
  VAPID_SUBJECT: z.string().trim().default('mailto:admin@campusly.local'),

  // Module secrets
  ID_CARD_TOKEN_SECRET: z.string().trim().optional(),
  FEE_MOCK_PAYMENT_SECRET: z.string().trim().optional(),
  RAZORPAY_KEY_ID: z.string().trim().optional(),
  RAZORPAY_KEY_SECRET: z.string().trim().optional(),
  OUTPASS_TOKEN_SECRET: z.string().trim().optional(),
  OUTPASS_PARENT_CONFIRM_SECRET: z.string().trim().optional(),
  SPORTS_QR_SECRET: z.string().trim().optional(),
  HEALTH_CERT_SECRET: z.string().trim().optional(),
  TRANSPORT_QR_SECRET: z.string().trim().optional(),
  VISITOR_QR_SECRET: z.string().trim().optional(),
  GATE_QR_SECRET: z.string().trim().optional(),

  // LLM / Chatbot
  LLM_PROVIDER: z.string().trim().default('mock'),
  LLM_API_KEY: z.string().trim().optional(),
  LLM_MODEL: z.string().trim().optional(),
  LLM_BASE_URL: z.string().trim().optional(),
  CHATBOT_DAILY_LIMIT: optionalPositiveInt(50),
  CHATBOT_RATE_LIMIT_PER_MINUTE: optionalPositiveInt(12),

  // Campus / Module configuration
  ATTENDANCE_CODE_TTL_SECONDS: optionalPositiveInt(120),
  CAMPUS_LAT: z.string().trim().optional(),
  CAMPUS_LNG: z.string().trim().optional(),
  CAMPUS_RADIUS_METERS: optionalPositiveInt(250),
  LOST_FOUND_EXPIRY_DAYS: optionalPositiveInt(30),
  LIBRARY_FINE_PER_DAY: optionalNonNegativeNumber(5),
  LIBRARY_RESERVATION_HOLD_HOURS: optionalPositiveInt(48),
  LIBRARY_MAX_BOOKS_PER_USER: optionalPositiveInt(5),
  LIBRARY_ISSUE_DAYS: optionalPositiveInt(14),
  LIBRARY_MAX_RENEWALS: optionalPositiveInt(2),
  INTERVIEW_CUTOFF_HOURS: optionalNonNegativeNumber(2),
  INTERVIEW_REMINDER_MINUTES: optionalPositiveInt(60),
  MARKETPLACE_LISTING_EXPIRY_DAYS: optionalPositiveInt(30),
  MARKETPLACE_MAX_LISTINGS_PER_DAY: optionalPositiveInt(5),
  CARPOOL_CANCEL_CUTOFF_HOURS: optionalNonNegativeNumber(1),
  FEEDBACK_RATE_LIMIT_PER_USER: optionalPositiveInt(5),
  FEEDBACK_RATE_LIMIT_PER_IP: optionalPositiveInt(15),
  FEEDBACK_RATE_WINDOW_SECONDS: optionalPositiveInt(3600),
  COURSE_FEEDBACK_MIN_RESPONSES: optionalPositiveInt(1),
  CURRENT_SEMESTER_LABEL: z.string().trim().default('2026-ODD'),
  COUNSELLING_CUTOFF_HOURS: optionalNonNegativeNumber(2),
  COUNSELLING_REMINDER_MINUTES: optionalPositiveInt(60),
  COUNSELLING_HELPLINE_PRIMARY_LABEL: z.string().trim().default('National Mental Health Helpline'),
  COUNSELLING_HELPLINE_PRIMARY: z.string().trim().default('14416'),
  COUNSELLING_HELPLINE_CAMPUS_LABEL: z.string().trim().default('Campus Counselling Desk'),
  COUNSELLING_HELPLINE_CAMPUS: z.string().trim().default('+91 00000 00000'),
  COUNSELLING_HELPLINE_EMERGENCY_LABEL: z.string().trim().default('Campus Emergency / Security'),
  COUNSELLING_HELPLINE_EMERGENCY: z.string().trim().default('112'),
  CAMPUS_MAP_NAME: z.string().trim().default('Campusly Main Campus'),
  CAMPUS_MAP_DEFAULT_LAT: z.coerce.number().default(28.545),
  CAMPUS_MAP_DEFAULT_LNG: z.coerce.number().default(77.1926),
  CAMPUS_MAP_DEFAULT_ZOOM: optionalPositiveInt(16),
  ANALYTICS_CACHE_TTL_SECONDS: optionalPositiveInt(120),
  OUTPASS_LATE_GRACE_MINUTES: optionalPositiveInt(15),
  COMPLAINT_REOPEN_WINDOW_DAYS: optionalPositiveInt(7),
  MESS_SKIP_CUTOFF_HOURS: optionalNonNegativeNumber(2),
  REP_FORUM_UPVOTE: optionalPositiveInt(5),
  REP_FORUM_ACCEPTED: optionalPositiveInt(15),
  REP_FORUM_VERIFIED: optionalPositiveInt(20),
  REP_NOTE_UPLOAD: optionalPositiveInt(10),
  REP_NOTE_VERIFIED: optionalPositiveInt(20),
  REP_NOTE_FIVE_STAR: optionalPositiveInt(5),
  SPORTS_MAX_BOOKINGS_PER_DAY: optionalPositiveInt(2),
  SPORTS_MAX_BOOKINGS_PER_WEEK: optionalPositiveInt(6),
  SPORTS_CANCEL_CUTOFF_HOURS: optionalNonNegativeNumber(2),
  SPORTS_NOSHOW_THRESHOLD: optionalPositiveInt(3),
  SPORTS_RESTRICTION_DAYS: optionalPositiveInt(7),
  GYM_CANCEL_CUTOFF_HOURS: optionalNonNegativeNumber(1),
  HEALTH_CANCEL_CUTOFF_HOURS: optionalNonNegativeNumber(2),
  HEALTH_EMERGENCY_AMBULANCE: z.string().trim().default('108'),
  HEALTH_EMERGENCY_CAMPUS_PHONE: z.string().trim().default('+91 00000 00000'),
  HEALTH_EMERGENCY_SECURITY: z.string().trim().default('112'),
  HEALTH_CENTRE_HOURS: z.string().trim().default('Mon-Sun, 8:00 AM - 10:00 PM (24/7 Emergency)'),
  TRANSPORT_LOCATION_INTERVAL_MS: optionalPositiveInt(3000),
  VISITOR_RETENTION_DAYS: optionalPositiveInt(90),
});

export type ValidatedEnv = z.infer<typeof envSchema>;

export interface RuntimeConfig {
  nodeEnv: 'development' | 'test' | 'production';
  isProduction: boolean;
  isTest: boolean;
  isDevelopment: boolean;
  port: number;
  corsOrigins: string[];
  logLevel: 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace' | 'silent';
  cookieFlags: {
    httpOnly: true;
    secure: boolean;
    sameSite: 'lax' | 'strict';
    path: string;
  };
  rateLimits: {
    globalMax: number;
    globalWindowSeconds: number;
    authMax: number;
    authWindowSeconds: number;
  };
  runCronJobs: boolean;
  cronLockTtlMs: number;
  redisRequired: boolean;
}

const PRODUCTION_SECRET_FIELDS = [
  'ID_CARD_TOKEN_SECRET',
  'FEE_MOCK_PAYMENT_SECRET',
  'OUTPASS_TOKEN_SECRET',
  'OUTPASS_PARENT_CONFIRM_SECRET',
  'SPORTS_QR_SECRET',
  'HEALTH_CERT_SECRET',
  'TRANSPORT_QR_SECRET',
  'VISITOR_QR_SECRET',
  'GATE_QR_SECRET',
] as const;

export function validateEnv(source: NodeJS.ProcessEnv = process.env): ValidatedEnv {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${details}`);
  }

  const data = parsed.data;
  const errors: string[] = [];

  if (data.SENTRY_DSN) {
    try {
      new URL(data.SENTRY_DSN);
    } catch {
      errors.push('SENTRY_DSN must be a valid URL when provided.');
    }
  }

  if (data.STORAGE_DRIVER === 's3') {
    if (!data.S3_BUCKET) errors.push('S3_BUCKET is required when STORAGE_DRIVER=s3.');
    if (!data.S3_ACCESS_KEY_ID) {
      errors.push('S3_ACCESS_KEY_ID is required when STORAGE_DRIVER=s3.');
    }
    if (!data.S3_SECRET_ACCESS_KEY) {
      errors.push('S3_SECRET_ACCESS_KEY is required when STORAGE_DRIVER=s3.');
    }
  }

  if (data.STORAGE_DRIVER === 'cloudinary') {
    if (!data.CLOUDINARY_CLOUD_NAME || !data.CLOUDINARY_API_KEY || !data.CLOUDINARY_API_SECRET) {
      errors.push(
        'CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET are required when STORAGE_DRIVER=cloudinary.',
      );
    }
  }

  if (data.NODE_ENV === 'production') {
    if (!data.DATABASE_URL) {
      errors.push('DATABASE_URL is required in production.');
    } else if (!/^postgres(ql)?:\/\//i.test(data.DATABASE_URL)) {
      errors.push('DATABASE_URL must be a postgresql:// connection URI.');
    }

    if (!data.REDIS_URL) {
      errors.push('REDIS_URL is required in production.');
    }

    if (!data.CLIENT_URL) {
      errors.push('CLIENT_URL is required in production.');
    } else if (data.CLIENT_URL.split(',').some((origin) => origin.trim() === '*')) {
      errors.push('CLIENT_URL must not contain wildcard "*" in production.');
    }

    if (!data.JWT_ACCESS_SECRET || data.JWT_ACCESS_SECRET.length < 32) {
      errors.push('JWT_ACCESS_SECRET must be at least 32 characters in production.');
    } else if (isPlaceholder(data.JWT_ACCESS_SECRET)) {
      errors.push('JWT_ACCESS_SECRET must not use an example placeholder value in production.');
    }

    if (!data.JWT_REFRESH_SECRET || data.JWT_REFRESH_SECRET.length < 32) {
      errors.push('JWT_REFRESH_SECRET must be at least 32 characters in production.');
    } else if (isPlaceholder(data.JWT_REFRESH_SECRET)) {
      errors.push('JWT_REFRESH_SECRET must not use an example placeholder value in production.');
    }

    for (const secretField of PRODUCTION_SECRET_FIELDS) {
      const value = data[secretField];
      if (value && isPlaceholder(value)) {
        errors.push(`${secretField} must not use an example placeholder value in production.`);
      }
      if (value && value.length < 16) {
        errors.push(`${secretField} must be at least 16 characters when set in production.`);
      }
    }

    if (!data.RAZORPAY_KEY_ID && !data.FEE_MOCK_PAYMENT_SECRET) {
      errors.push(
        'FEE_MOCK_PAYMENT_SECRET is required in production when RAZORPAY_KEY_ID is unset.',
      );
    }

    if (!data.ID_CARD_TOKEN_SECRET) {
      errors.push('ID_CARD_TOKEN_SECRET is required in production.');
    }
  }

  if (errors.length > 0) {
    throw new Error(
      `Environment validation failed (${data.NODE_ENV}):\n${errors.map((e) => `  - ${e}`).join('\n')}`,
    );
  }

  return data;
}

export function getRuntimeConfig(source: NodeJS.ProcessEnv = process.env): RuntimeConfig {
  const env = validateEnv(source);
  const isProduction = env.NODE_ENV === 'production';
  const isTest = env.NODE_ENV === 'test' || Boolean(source.VITEST);
  const isDevelopment = !isProduction && !isTest;

  const corsOrigins = env.CLIENT_URL.split(',')
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter(Boolean);

  const defaultLogLevel = isTest ? 'silent' : isProduction ? 'info' : 'debug';

  return {
    nodeEnv: env.NODE_ENV,
    isProduction,
    isTest,
    isDevelopment,
    port: env.PORT,
    corsOrigins: corsOrigins.length > 0 ? corsOrigins : ['http://localhost:5173'],
    logLevel: env.LOG_LEVEL ?? defaultLogLevel,
    cookieFlags: {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? 'strict' : 'lax',
      path: '/',
    },
    rateLimits: {
      globalMax: env.RATE_LIMIT_GLOBAL_MAX ?? (isDevelopment ? 1200 : 600),
      globalWindowSeconds: 60,
      authMax: env.RATE_LIMIT_AUTH_MAX ?? (isDevelopment ? 60 : 20),
      authWindowSeconds: 15 * 60,
    },
    runCronJobs: env.RUN_CRON_JOBS ?? !isTest,
    cronLockTtlMs: env.CRON_LOCK_TTL_MS,
    redisRequired: env.REDIS_REQUIRED ?? isProduction,
  };
}
