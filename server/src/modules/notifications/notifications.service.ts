import * as webpush from 'web-push';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../config/db.js';
import { emitUserNotification } from '../../config/socket.js';
import { AppError } from '../../utils/AppError.js';
import type {
  ListNotificationsQuery,
  PushSubscribeInput,
  UpdatePreferencesInput,
} from './notifications.validation.js';

export interface NotifyPayload {
  type: string;
  title: string;
  body: string;
  link?: string | null;
  metadata?: Prisma.InputJsonValue;
}

let vapidConfigured = false;
let vapidAttempted = false;

function ensureVapidConfigured(): boolean {
  if (vapidAttempted) return vapidConfigured;
  vapidAttempted = true;

  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim() || 'mailto:admin@campusly.local';

  if (!publicKey || !privateKey) {
    vapidConfigured = false;
    return false;
  }

  try {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    vapidConfigured = true;
  } catch {
    vapidConfigured = false;
  }
  return vapidConfigured;
}

/**
 * Reset cached VAPID configuration state (useful in tests).
 */
export function resetVapidConfigForTest(): void {
  vapidConfigured = false;
  vapidAttempted = false;
}

/**
 * Reusable server-side notification dispatcher for all Campusly modules.
 * - Filters out users who disabled this notification `type` in NotificationPreference.
 * - Persists Notification rows in PostgreSQL.
 * - Emits `notification:new` to each user's private Socket.IO room (`user:<id>`).
 * - Optionally sends Web Push notifications if VAPID keys are configured.
 */
export async function notify(
  userIds: string | string[],
  payload: NotifyPayload,
): Promise<{ createdCount: number; pushedCount: number }> {
  const uniqueUserIds = Array.from(
    new Set((Array.isArray(userIds) ? userIds : [userIds]).filter((id) => Boolean(id))),
  );

  if (uniqueUserIds.length === 0) {
    return { createdCount: 0, pushedCount: 0 };
  }

  const preferences = await prisma.notificationPreference.findMany({
    where: { userId: { in: uniqueUserIds } },
    select: { userId: true, pushEnabled: true, disabledTypes: true },
  });

  const prefMap = new Map(preferences.map((p) => [p.userId, p]));
  const eligibleUserIds = uniqueUserIds.filter((uid) => {
    const pref = prefMap.get(uid);
    if (!pref) return true;
    return !pref.disabledTypes.includes(payload.type);
  });

  if (eligibleUserIds.length === 0) {
    return { createdCount: 0, pushedCount: 0 };
  }

  const created = await prisma.notification.createManyAndReturn({
    data: eligibleUserIds.map((userId) => ({
      userId,
      type: payload.type,
      title: payload.title,
      body: payload.body,
      link: payload.link ?? null,
      ...(payload.metadata !== undefined ? { metadata: payload.metadata } : {}),
    })),
  });

  for (const item of created) {
    emitUserNotification(item.userId, 'notification:new', item);
  }

  let pushedCount = 0;
  if (ensureVapidConfigured()) {
    const pushEligibleIds = eligibleUserIds.filter((uid) => {
      const pref = prefMap.get(uid);
      return pref ? pref.pushEnabled : true;
    });

    if (pushEligibleIds.length > 0) {
      const subscriptions = await prisma.pushSubscription.findMany({
        where: { userId: { in: pushEligibleIds } },
      });

      const pushBody = JSON.stringify({
        title: payload.title,
        body: payload.body,
        type: payload.type,
        link: payload.link ?? '/notifications',
      });

      const staleIds: string[] = [];
      await Promise.all(
        subscriptions.map(async (sub) => {
          try {
            await webpush.sendNotification(
              {
                endpoint: sub.endpoint,
                keys: { p256dh: sub.p256dh, auth: sub.auth },
              },
              pushBody,
            );
            pushedCount += 1;
          } catch (err: unknown) {
            const statusCode =
              typeof err === 'object' && err !== null && 'statusCode' in err
                ? (err as { statusCode?: number }).statusCode
                : undefined;
            if (statusCode === 404 || statusCode === 410) {
              staleIds.push(sub.id);
            }
          }
        }),
      );

      if (staleIds.length > 0) {
        await prisma.pushSubscription.deleteMany({
          where: { id: { in: staleIds } },
        });
      }
    }
  }

  return { createdCount: created.length, pushedCount };
}

export async function listNotifications(userId: string, query: ListNotificationsQuery) {
  const where: Prisma.NotificationWhereInput = {
    userId,
    ...(query.unreadOnly ? { read: false } : {}),
    ...(query.type ? { type: query.type } : {}),
  };

  const skip = (query.page - 1) * query.limit;
  const [items, total, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take: query.limit,
    }),
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { userId, read: false } }),
  ]);

  return {
    items,
    unreadCount,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getUnreadCount(userId: string) {
  const count = await prisma.notification.count({
    where: { userId, read: false },
  });
  return { count };
}

export async function markNotificationRead(userId: string, notificationId: string) {
  const existing = await prisma.notification.findUnique({
    where: { id: notificationId },
  });

  if (!existing || existing.userId !== userId) {
    throw new AppError('Notification not found', 404, 'NOTIFICATION_NOT_FOUND');
  }

  if (existing.read) return existing;

  return prisma.notification.update({
    where: { id: notificationId },
    data: { read: true, readAt: new Date() },
  });
}

export async function markAllNotificationsRead(userId: string) {
  const result = await prisma.notification.updateMany({
    where: { userId, read: false },
    data: { read: true, readAt: new Date() },
  });
  return { updatedCount: result.count };
}

export async function deleteNotification(userId: string, notificationId: string) {
  const existing = await prisma.notification.findUnique({
    where: { id: notificationId },
  });

  if (!existing || existing.userId !== userId) {
    throw new AppError('Notification not found', 404, 'NOTIFICATION_NOT_FOUND');
  }

  await prisma.notification.delete({ where: { id: notificationId } });
  return { id: notificationId, deleted: true };
}

export async function getPreferences(userId: string) {
  const pref = await prisma.notificationPreference.findUnique({
    where: { userId },
  });

  return (
    pref ?? {
      userId,
      pushEnabled: true,
      disabledTypes: [] as string[],
    }
  );
}

export async function updatePreferences(userId: string, input: UpdatePreferencesInput) {
  return prisma.notificationPreference.upsert({
    where: { userId },
    create: {
      userId,
      pushEnabled: input.pushEnabled ?? true,
      disabledTypes: input.disabledTypes ?? [],
    },
    update: {
      ...(input.pushEnabled !== undefined ? { pushEnabled: input.pushEnabled } : {}),
      ...(input.disabledTypes !== undefined ? { disabledTypes: input.disabledTypes } : {}),
    },
  });
}

export function getVapidPublicKey() {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim() || null;
  const enabled = ensureVapidConfigured();
  return { publicKey: enabled ? publicKey : null, enabled };
}

export async function savePushSubscription(userId: string, input: PushSubscribeInput) {
  return prisma.pushSubscription.upsert({
    where: { endpoint: input.endpoint },
    create: {
      userId,
      endpoint: input.endpoint,
      p256dh: input.keys.p256dh,
      auth: input.keys.auth,
      userAgent: input.userAgent ?? null,
    },
    update: {
      userId,
      p256dh: input.keys.p256dh,
      auth: input.keys.auth,
      userAgent: input.userAgent ?? null,
    },
  });
}

export async function removePushSubscription(userId: string, endpoint: string) {
  await prisma.pushSubscription.deleteMany({
    where: { userId, endpoint },
  });
  return { unsubscribed: true };
}
