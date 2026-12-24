import { api, type ApiResponse } from '../../lib/api';

export interface NotificationItem {
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  read: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface PaginatedNotifications {
  items: NotificationItem[];
  unreadCount: number;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface NotificationPreferences {
  userId: string;
  pushEnabled: boolean;
  disabledTypes: string[];
}

export const ALL_NOTIFICATION_TYPES: Array<{ key: string; label: string }> = [
  { key: 'CHAT', label: 'Direct & Group Chat' },
  { key: 'NOTICE', label: 'Campus Notices' },
  { key: 'CLUB', label: 'Club Announcements' },
  { key: 'EVENT', label: 'Events & Waitlists' },
  { key: 'ASSIGNMENT', label: 'Assignments' },
  { key: 'ATTENDANCE', label: 'Attendance Alerts' },
  { key: 'DOUBT', label: 'Doubt Forum Replies' },
  { key: 'LOST_FOUND', label: 'Lost & Found Claims' },
  { key: 'CANTEEN', label: 'Canteen Orders' },
  { key: 'SYSTEM', label: 'System Updates' },
];

export async function fetchNotifications(params?: {
  page?: number;
  limit?: number;
  unreadOnly?: boolean;
  type?: string;
}): Promise<PaginatedNotifications> {
  const { data } = await api.get<ApiResponse<PaginatedNotifications>>('/notifications', {
    params,
  });
  return data.data;
}

export async function fetchUnreadCount(): Promise<number> {
  const { data } = await api.get<ApiResponse<{ count: number }>>('/notifications/unread-count');
  return data.data.count;
}

export async function markNotificationRead(id: string): Promise<NotificationItem> {
  const { data } = await api.patch<ApiResponse<NotificationItem>>(`/notifications/${id}/read`);
  return data.data;
}

export async function markAllNotificationsRead(): Promise<{ updatedCount: number }> {
  const { data } =
    await api.patch<ApiResponse<{ updatedCount: number }>>('/notifications/read-all');
  return data.data;
}

export async function deleteNotification(id: string): Promise<void> {
  await api.delete(`/notifications/${id}`);
}

export async function fetchNotificationPreferences(): Promise<NotificationPreferences> {
  const { data } = await api.get<ApiResponse<NotificationPreferences>>(
    '/notifications/preferences',
  );
  return data.data;
}

export async function updateNotificationPreferences(payload: {
  pushEnabled?: boolean;
  disabledTypes?: string[];
}): Promise<NotificationPreferences> {
  const { data } = await api.patch<ApiResponse<NotificationPreferences>>(
    '/notifications/preferences',
    payload,
  );
  return data.data;
}

export async function fetchVapidPublicKey(): Promise<{
  publicKey: string | null;
  enabled: boolean;
}> {
  const { data } = await api.get<ApiResponse<{ publicKey: string | null; enabled: boolean }>>(
    '/notifications/push/vapid-public-key',
  );
  return data.data;
}

export async function subscribeWebPush(subscription: PushSubscription): Promise<void> {
  const json = subscription.toJSON();
  await api.post('/notifications/push/subscribe', {
    endpoint: json.endpoint,
    keys: json.keys,
    userAgent: navigator.userAgent,
  });
}

export async function unsubscribeWebPush(endpoint: string): Promise<void> {
  await api.post('/notifications/push/unsubscribe', { endpoint });
}
