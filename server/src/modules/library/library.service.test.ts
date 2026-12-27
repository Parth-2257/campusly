import { LibraryIssueStatus } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockPrisma = {
  libraryIssue: {
    findUnique: vi.fn(),
  },
};

vi.mock('../../config/db.js', () => ({ prisma: mockPrisma }));

const { calculateOverdueFine, canRenewIssue, canUserBorrowMore, renewBook } =
  await import('./library.service.js');

describe('Library Service Helpers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('calculates zero fine when returned before or on due date', () => {
    const due = new Date('2026-12-24T12:00:00Z');
    const returnedOnTime = new Date('2026-12-24T10:00:00Z');
    expect(calculateOverdueFine(due, returnedOnTime, 5)).toBe(0);
  });

  it('calculates overdue fine per day', () => {
    const due = new Date('2026-12-20T12:00:00Z');
    const returnedLate = new Date('2026-12-23T12:00:00Z');
    expect(calculateOverdueFine(due, returnedLate, 10)).toBe(30);
  });

  it('enforces renewal limit', () => {
    expect(canRenewIssue(0, 2)).toBe(true);
    expect(canRenewIssue(1, 2)).toBe(true);
    expect(canRenewIssue(2, 2)).toBe(false);
  });

  it('enforces max books per user limit', () => {
    expect(canUserBorrowMore(4, 5)).toBe(true);
    expect(canUserBorrowMore(5, 5)).toBe(false);
  });

  it('returns HTTP 400 when attempting to renew an overdue or maxed-out issue', async () => {
    mockPrisma.libraryIssue.findUnique.mockResolvedValue({
      id: 'issue-1',
      userId: 'stu-1',
      status: LibraryIssueStatus.OVERDUE,
      renewalCount: 0,
    });

    await expect(renewBook('issue-1', 'stu-1', false)).rejects.toMatchObject({
      statusCode: 400,
    });
  });
});
