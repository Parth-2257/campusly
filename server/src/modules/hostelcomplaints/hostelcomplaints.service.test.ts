import { describe, expect, it, vi } from 'vitest';

vi.mock('../../config/db.js', () => ({ prisma: {} }));
vi.mock('../notifications/notifications.service.js', () => ({
  notify: vi.fn().mockResolvedValue({ createdCount: 0, pushedCount: 0 }),
}));

const { canReopenComplaint } = await import('./hostelcomplaints.service.js');

describe('Hostel Complaints Rules', () => {
  it('allows reopening within window and blocks after expiry', () => {
    const resolvedAt = new Date('2026-12-20T10:00:00Z');
    expect(canReopenComplaint(resolvedAt, new Date('2026-12-25T10:00:00Z'), 7)).toBe(true);
    expect(canReopenComplaint(resolvedAt, new Date('2026-12-29T10:00:00Z'), 7)).toBe(false);
    expect(canReopenComplaint(null, new Date('2026-12-25T10:00:00Z'), 7)).toBe(false);
  });
});
