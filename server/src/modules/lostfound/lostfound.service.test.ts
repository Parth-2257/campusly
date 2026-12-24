import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LostFoundClaimStatus, LostFoundStatus, Role } from '@prisma/client';

const mockTx = {
  lostFoundClaim: {
    update: vi.fn(),
    updateMany: vi.fn(),
  },
  lostFoundItem: {
    update: vi.fn(),
  },
};

const mockPrisma = {
  lostFoundItem: {
    findUnique: vi.fn(),
    updateMany: vi.fn(),
  },
  lostFoundClaim: {
    findUnique: vi.fn(),
    upsert: vi.fn(),
  },
  $transaction: vi.fn(async (cb: (tx: typeof mockTx) => Promise<unknown>) => cb(mockTx)),
};

const emitUserNotification = vi.fn();

vi.mock('../../config/db.js', () => ({ prisma: mockPrisma }));
vi.mock('../../config/socket.js', () => ({
  emitUserNotification,
}));

const {
  assertCanModifyItem,
  computeExpiryDate,
  publicPosterSelect,
  reviewClaim,
  submitClaim,
} = await import('./lostfound.service.js');

const poster = { id: 'stu-poster', email: 'poster@campusly.local', role: Role.STUDENT };
const claimant = { id: 'stu-claimant', email: 'claim@campusly.local', role: Role.STUDENT };
const otherStudent = { id: 'stu-other', email: 'other@campusly.local', role: Role.STUDENT };
const admin = { id: 'adm-1', email: 'admin@campusly.local', role: Role.ADMIN };

describe('lost & found claim flow and privacy', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.lostFoundItem.updateMany.mockResolvedValue({ count: 0 });
  });

  it('never exposes poster email or phone in publicPosterSelect', () => {
    expect('email' in publicPosterSelect).toBe(false);
    expect('phone' in publicPosterSelect).toBe(false);
    expect(publicPosterSelect.name).toBe(true);
  });

  it('blocks poster from claiming their own item and blocks claims on resolved items', async () => {
    mockPrisma.lostFoundItem.findUnique.mockResolvedValue({
      id: 'lf-1',
      title: 'Blue Bottle',
      status: LostFoundStatus.OPEN,
      posterId: poster.id,
    });

    await expect(
      submitClaim(poster, 'lf-1', { message: 'This is my bottle' }),
    ).rejects.toMatchObject({ statusCode: 400, code: 'CANNOT_CLAIM_OWN_ITEM' });

    mockPrisma.lostFoundItem.findUnique.mockResolvedValue({
      id: 'lf-1',
      title: 'Blue Bottle',
      status: LostFoundStatus.RESOLVED,
      posterId: poster.id,
    });

    await expect(
      submitClaim(claimant, 'lf-1', { message: 'I left it in room 301' }),
    ).rejects.toMatchObject({ statusCode: 400, code: 'ITEM_NOT_OPEN' });
  });

  it('approving a claim marks the claim APPROVED, rejects other pending claims, and resolves the item', async () => {
    mockPrisma.lostFoundItem.findUnique.mockResolvedValue({
      id: 'lf-1',
      title: 'TI-84 Calculator',
      posterId: poster.id,
      status: LostFoundStatus.OPEN,
    });
    mockPrisma.lostFoundClaim.findUnique.mockResolvedValue({
      id: 'claim-1',
      itemId: 'lf-1',
      claimantId: claimant.id,
      status: LostFoundClaimStatus.PENDING,
    });
    mockTx.lostFoundClaim.update.mockResolvedValue({
      id: 'claim-1',
      itemId: 'lf-1',
      claimantId: claimant.id,
      status: LostFoundClaimStatus.APPROVED,
      claimant: { id: claimant.id, name: 'Claimant' },
    });

    const res = await reviewClaim(poster, 'lf-1', 'claim-1', {
      status: LostFoundClaimStatus.APPROVED,
      reviewerNote: 'Verified serial number.',
    });

    expect(res.status).toBe(LostFoundClaimStatus.APPROVED);
    expect(mockTx.lostFoundClaim.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          itemId: 'lf-1',
          id: { not: 'claim-1' },
          status: LostFoundClaimStatus.PENDING,
        }),
        data: expect.objectContaining({ status: LostFoundClaimStatus.REJECTED }),
      }),
    );
    expect(mockTx.lostFoundItem.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'lf-1' },
        data: expect.objectContaining({ status: LostFoundStatus.RESOLVED }),
      }),
    );
    expect(emitUserNotification).toHaveBeenCalledWith(
      claimant.id,
      'lostfound:claim:updated',
      expect.objectContaining({ status: LostFoundClaimStatus.APPROVED }),
    );
  });

  it('allows only poster or admin to modify/moderate an item', () => {
    expect(() => assertCanModifyItem(poster, { posterId: poster.id })).not.toThrow();
    expect(() => assertCanModifyItem(admin, { posterId: poster.id })).not.toThrow();
    expect(() => assertCanModifyItem(otherStudent, { posterId: poster.id })).toThrow();
  });

  it('computes configurable expiry dates accurately', () => {
    const base = new Date('2026-12-01T00:00:00.000Z');
    const exp = computeExpiryDate(base, 14);
    expect(exp.toISOString()).toBe('2026-12-15T00:00:00.000Z');
  });
});
