import crypto from 'node:crypto';
import { Redis } from 'ioredis';
import { logger } from './logger.js';

const ONLINE_SET_KEY = 'campusly:online_users';
const USER_SOCKETS_PREFIX = 'campusly:user_sockets:';
const RATE_LIMIT_PREFIX = 'campusly:ratelimit:';
const LOCK_PREFIX = 'campusly:lock:';

let redisClient: Redis | null = null;
let redisAvailable = false;

// In-memory fallbacks when Redis is unavailable (e.g., unit tests or local dev without Redis)
const memoryUserSockets = new Map<string, Set<string>>();
const memoryRateLimits = new Map<string, { count: number; expiresAt: number }>();

const RELEASE_LOCK_LUA = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end
`;

export function initRedis(): Redis | null {
  if (process.env.NODE_ENV === 'test' || process.env.VITEST) {
    return null;
  }
  if (redisClient) return redisClient;

  const url = process.env.REDIS_URL || 'redis://localhost:6379';
  const client = new Redis(url, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    retryStrategy(times) {
      if (times > 5) return Math.min(times * 500, 5000);
      return Math.min(times * 200, 2000);
    },
  });

  client.on('ready', () => {
    redisAvailable = true;
    logger.info('Redis client ready');
  });

  client.on('error', (err) => {
    if (redisAvailable) {
      logger.warn({ err: err.message }, 'Redis connection error');
    }
    redisAvailable = false;
  });

  client.on('close', () => {
    redisAvailable = false;
  });

  void client.connect().catch((err: unknown) => {
    redisAvailable = false;
    logger.warn(
      { err: err instanceof Error ? err.message : String(err) },
      'Redis initial connect failed; using in-memory fallback where permitted',
    );
  });

  redisClient = client;
  return redisClient;
}

export function getRedisClient(): Redis | null {
  return redisClient;
}

export function isRedisAvailable(): boolean {
  return redisAvailable && redisClient !== null;
}

export async function pingRedis(): Promise<boolean> {
  if (!redisClient) return false;
  try {
    const reply = await redisClient.ping();
    const ok = reply === 'PONG';
    redisAvailable = ok;
    return ok;
  } catch {
    redisAvailable = false;
    return false;
  }
}

export async function closeRedis(): Promise<void> {
  if (!redisClient) return;
  const client = redisClient;
  redisClient = null;
  redisAvailable = false;
  try {
    await client.quit();
  } catch {
    client.disconnect();
  }
}

export async function acquireDistributedLock(
  lockName: string,
  ttlMs: number,
): Promise<{ acquired: boolean; token: string | null }> {
  if (!isRedisAvailable() || !redisClient) {
    return { acquired: true, token: null };
  }

  const token = crypto.randomUUID();
  const key = `${LOCK_PREFIX}${lockName}`;
  try {
    const result = await redisClient.set(key, token, 'PX', ttlMs, 'NX');
    return { acquired: result === 'OK', token: result === 'OK' ? token : null };
  } catch {
    // Allow single-node execution if Redis momentarily fails
    return { acquired: true, token: null };
  }
}

export async function releaseDistributedLock(
  lockName: string,
  token: string | null,
): Promise<void> {
  if (!token || !isRedisAvailable() || !redisClient) return;
  const key = `${LOCK_PREFIX}${lockName}`;
  try {
    await redisClient.eval(RELEASE_LOCK_LUA, 1, key, token);
  } catch {
    // Lock expires automatically via TTL
  }
}

export async function markUserOnline(userId: string, socketId: string): Promise<boolean> {
  if (isRedisAvailable() && redisClient) {
    try {
      const socketKey = `${USER_SOCKETS_PREFIX}${userId}`;
      const prevCount = await redisClient.scard(socketKey);
      await redisClient.sadd(socketKey, socketId);
      await redisClient.expire(socketKey, 60 * 60 * 24);
      await redisClient.sadd(ONLINE_SET_KEY, userId);
      return prevCount === 0;
    } catch {
      // Fallback to in-memory
    }
  }

  let sockets = memoryUserSockets.get(userId);
  const wasOffline = !sockets || sockets.size === 0;
  if (!sockets) {
    sockets = new Set();
    memoryUserSockets.set(userId, sockets);
  }
  sockets.add(socketId);
  return wasOffline;
}

export async function markUserOffline(userId: string, socketId: string): Promise<boolean> {
  if (isRedisAvailable() && redisClient) {
    try {
      const socketKey = `${USER_SOCKETS_PREFIX}${userId}`;
      await redisClient.srem(socketKey, socketId);
      const remaining = await redisClient.scard(socketKey);
      if (remaining === 0) {
        await redisClient.srem(ONLINE_SET_KEY, userId);
        return true;
      }
      return false;
    } catch {
      // Fallback to in-memory
    }
  }

  const sockets = memoryUserSockets.get(userId);
  if (!sockets) return true;
  sockets.delete(socketId);
  if (sockets.size === 0) {
    memoryUserSockets.delete(userId);
    return true;
  }
  return false;
}

export async function isUserOnline(userId: string): Promise<boolean> {
  if (isRedisAvailable() && redisClient) {
    try {
      const member = await redisClient.sismember(ONLINE_SET_KEY, userId);
      return member === 1;
    } catch {
      // Fallback to in-memory
    }
  }

  const sockets = memoryUserSockets.get(userId);
  return Boolean(sockets && sockets.size > 0);
}

export async function getOnlineUserIds(userIds: string[]): Promise<Set<string>> {
  const uniqueIds = Array.from(new Set(userIds));
  if (uniqueIds.length === 0) return new Set();

  if (isRedisAvailable() && redisClient) {
    try {
      const results = await redisClient.smismember(ONLINE_SET_KEY, ...uniqueIds);
      const online = new Set<string>();
      uniqueIds.forEach((id, idx) => {
        if (results[idx] === 1) online.add(id);
      });
      return online;
    } catch {
      // Fallback to in-memory
    }
  }

  const online = new Set<string>();
  for (const id of uniqueIds) {
    const sockets = memoryUserSockets.get(id);
    if (sockets && sockets.size > 0) online.add(id);
  }
  return online;
}

export async function checkRateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<{ allowed: boolean; remaining: number }> {
  if (isRedisAvailable() && redisClient) {
    try {
      const fullKey = `${RATE_LIMIT_PREFIX}${key}`;
      const count = await redisClient.incr(fullKey);
      if (count === 1) {
        await redisClient.expire(fullKey, windowSeconds);
      }
      return {
        allowed: count <= limit,
        remaining: Math.max(0, limit - count),
      };
    } catch {
      // Fallback to in-memory
    }
  }

  const now = Date.now();
  const entry = memoryRateLimits.get(key);
  if (!entry || entry.expiresAt <= now) {
    memoryRateLimits.set(key, { count: 1, expiresAt: now + windowSeconds * 1000 });
    return { allowed: true, remaining: limit - 1 };
  }

  entry.count += 1;
  return {
    allowed: entry.count <= limit,
    remaining: Math.max(0, limit - entry.count),
  };
}
