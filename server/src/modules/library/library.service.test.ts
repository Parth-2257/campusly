import { describe, expect, it } from 'vitest';
import { calculateOverdueFine, canRenewIssue, canUserBorrowMore } from './library.service.js';

describe('Library Service Helpers', () => {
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
});
