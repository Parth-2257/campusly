# Campusly Notifications Guide

All Campusly backend modules can send persistent, real-time, and Web Push notifications using the reusable `notify` helper exported from `server/src/modules/notifications/notifications.service.ts`.

## How `notify()` Works

1. **Preferences check**: Filters out any user who has disabled that notification `type` in `NotificationPreference`.
2. **Database persistence**: Inserts `Notification` rows in PostgreSQL.
3. **Real-time Socket.IO**: Emits `notification:new` to each recipient's private room (`user:<userId>`), triggering the navbar bell badge and toast popup on connected clients.
4. **Web Push (optional)**: If `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` are configured in `.env`, sends a browser push notification to registered `PushSubscription` endpoints (safe no-op when keys are unset).

---

## Usage Example

```ts
import { notify } from '../notifications/notifications.service.js';

// Inside your service function (e.g., when a new notice, assignment, or announcement is created)
await notify(recipientUserIds, {
  type: 'NOTICE', // e.g. 'NOTICE' | 'ASSIGNMENT' | 'ATTENDANCE' | 'CLUB' | 'EVENT' | 'DOUBT' | 'CANTEEN' | 'LOST_FOUND' | 'CHAT' | 'SYSTEM'
  title: 'New Campus Notice',
  body: 'Mid-semester exam schedule has been published.',
  link: '/notices', // Optional client route to navigate when clicked
  metadata: { noticeId: notice.id }, // Optional JSON metadata
});
```

### Non-blocking Tip

If notification delivery should never fail the primary action (e.g. creating a club announcement or placing an order), call it without awaiting or attach `.catch(() => {})`:

```ts
void notify(memberIds, {
  type: 'CLUB',
  title: `${club.name}: ${announcement.title}`,
  body: announcement.content.slice(0, 160),
  link: `/clubs?clubId=${club.id}`,
}).catch(() => {
  // Non-blocking notification dispatch
});
```

---

## Reference Integration

See `createClubAnnouncement` in `server/src/modules/clubs/clubs.service.ts` for a live example of calling `notify()` when a new announcement is published.
