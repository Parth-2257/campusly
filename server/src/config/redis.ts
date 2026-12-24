import { Redis } from 'ioredis';

const ONLINE_SET_KEY = 'campusly:online_users';
const USER_SOCKETS_PREFIX = 'campusly:user_sockets:';
const RATE_LIMIT_PREFIX = 'campusly:ratelimit:';

let redisClient: Redis | null = null;
let redisAvailable = false;

// In-memory fallbacks when Redis is unavailable (e.g., unit tests or local dev without Redis)
const memoryUserSockets = new Map<string, Set<string>>();
const memoryRateLimits = new Map<string, { count: number; expiresAt: number }>();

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
      if (times > 3) return null;
      return Math.min(times * 200, 2000);
    },
  });

  client.on('ready', () => {
    redisAvailable = true;
  });

  client.on('error', () => {
    redisAvailable = false;
  });

  client.on('close', () => {
    redisAvailable = false;
  });

  void client.connect().catch(() => {
    redisAvailable = false;
  });

  redisClient = client;
  return redisClient;
}

export function isRedisAvailable(): boolean {
  return redisAvailable && redisClient !== null;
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
