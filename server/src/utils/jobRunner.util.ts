import { logger } from '../config/logger.js';
import { cronJobRunsTotal } from '../config/metrics.js';
import { acquireDistributedLock, releaseDistributedLock } from '../config/redis.js';

export interface ScheduledJobOptions {
  name: string;
  intervalMs: number;
  intervalEnvVar?: string;
  enabledEnvVar?: string;
  lockTtlMs?: number;
  run: () => Promise<unknown>;
}

const activeTimers = new Map<string, NodeJS.Timeout>();

function isCronGloballyEnabled(): boolean {
  if (process.env.NODE_ENV === 'test' || process.env.VITEST) return false;
  if (process.env.RUN_CRON_JOBS === 'false') return false;
  return true;
}

function resolveIntervalMs(defaultMs: number, envVar?: string): number {
  if (!envVar) return defaultMs;
  const raw = process.env[envVar];
  if (!raw) return defaultMs;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 1000 ? parsed : defaultMs;
}

function isJobEnabled(envVar?: string): boolean {
  if (!envVar) return true;
  return process.env[envVar] !== 'false';
}

export async function runLockedJob(
  name: string,
  run: () => Promise<unknown>,
  lockTtlMs?: number,
): Promise<void> {
  const defaultTtl = Number(process.env.CRON_LOCK_TTL_MS) || 55_000;
  const ttl = lockTtlMs ?? defaultTtl;
  const lockName = `cron:${name}`;

  const { acquired, token } = await acquireDistributedLock(lockName, ttl);
  if (!acquired) {
    cronJobRunsTotal.inc({ job: name, status: 'skipped_locked' });
    logger.debug({ job: name }, 'Scheduled job skipped because another instance holds the lock');
    return;
  }

  const startedAt = Date.now();
  try {
    const result = await run();
    const durationMs = Date.now() - startedAt;
    cronJobRunsTotal.inc({ job: name, status: 'success' });
    logger.info({ job: name, durationMs, result }, 'Scheduled job completed');
  } catch (err) {
    const durationMs = Date.now() - startedAt;
    cronJobRunsTotal.inc({ job: name, status: 'error' });
    logger.error({ job: name, durationMs, err }, 'Scheduled job failed');
  } finally {
    await releaseDistributedLock(lockName, token);
  }
}

export function registerScheduledJob(options: ScheduledJobOptions): NodeJS.Timeout | null {
  if (!isCronGloballyEnabled() || !isJobEnabled(options.enabledEnvVar)) {
    logger.debug({ job: options.name }, 'Scheduled job disabled by environment configuration');
    return null;
  }

  const existing = activeTimers.get(options.name);
  if (existing) {
    return existing;
  }

  const intervalMs = resolveIntervalMs(options.intervalMs, options.intervalEnvVar);
  const timer = setInterval(() => {
    void runLockedJob(options.name, options.run, options.lockTtlMs);
  }, intervalMs);
  timer.unref();

  activeTimers.set(options.name, timer);
  logger.info({ job: options.name, intervalMs }, 'Scheduled job registered');
  return timer;
}

export function stopAllScheduledJobs(): void {
  for (const [name, timer] of activeTimers.entries()) {
    clearInterval(timer);
    logger.debug({ job: name }, 'Scheduled job stopped');
  }
  activeTimers.clear();
}

export function listRegisteredJobs(): string[] {
  return Array.from(activeTimers.keys());
}
