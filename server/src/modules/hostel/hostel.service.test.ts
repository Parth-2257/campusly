import { HostelRoomStatus, OutpassStatus } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { assertRoomHasCapacity, canReviewOutpass } from './hostel.service.js';

describe('Hostel Service Guards', () => {
  it('allows allocation when room is available and under capacity', () => {
    expect(() => assertRoomHasCapacity(1, 2, HostelRoomStatus.AVAILABLE)).not.toThrow();
  });

  it('prevents over-allocation when room is at capacity', () => {
    expect(() => assertRoomHasCapacity(2, 2, HostelRoomStatus.AVAILABLE)).toThrow(
      'Room is already at full capacity',
    );
  });

  it('prevents allocation when room is under maintenance', () => {
    expect(() => assertRoomHasCapacity(0, 2, HostelRoomStatus.MAINTENANCE)).toThrow(
      'Room is under maintenance',
    );
  });

  it('allows outpass review only when pending', () => {
    expect(canReviewOutpass(OutpassStatus.PENDING)).toBe(true);
    expect(canReviewOutpass(OutpassStatus.APPROVED)).toBe(false);
    expect(canReviewOutpass(OutpassStatus.REJECTED)).toBe(false);
  });
});
