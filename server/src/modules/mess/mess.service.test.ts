import { MealType } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../config/db.js', () => ({ prisma: {} }));
vi.mock('../notifications/notifications.service.js', () => ({
  notify: vi.fn().mockResolvedValue({ createdCount: 0, pushedCount: 0 }),
}));

const { isBeforeSkipCutoff } = await import('./mess.service.js');

describe('Mess Service Rules', () => {
  it('enforces advance meal skip cutoff before meal start time', () => {
    const mealDate = new Date('2026-12-29T00:00:00Z'); // Lunch at 13:00 UTC
    expect(isBeforeSkipCutoff(mealDate, MealType.LUNCH, new Date('2026-12-29T10:30:00Z'), 2)).toBe(
      true,
    );
    expect(isBeforeSkipCutoff(mealDate, MealType.LUNCH, new Date('2026-12-29T11:30:00Z'), 2)).toBe(
      false,
    );
  });
});
