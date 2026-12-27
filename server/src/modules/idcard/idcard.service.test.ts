import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DigitalIdStatus, Role } from '@prisma/client';

const mockPrisma = {
  digitalIdCard: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
  },
  adminAuditLog: { create: vi.fn() },
};

vi.mock('../../config/db.js', () => ({ prisma: mockPrisma }));
vi.mock('../notifications/notifications.service.js', () => ({
  notify: vi.fn().mockResolvedValue({ createdCount: 0, pushedCount: 0 }),
}));

const {
  revokeIdCard,
  signIdCardToken,
  verifyPublicIdToken,
  verifySignedIdCardToken,
} = await import('./idcard.service.js');

const student = { id: 'stu-1', email: 's1@campusly.local', role: Role.STUDENT };

describe('digital ID card QR token signing, revocation & permissions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('signs short tokens without embedding raw personal data and rejects tampered/expired tokens', () => {
    const futureExp = Math.floor(Date.now() / 1000) + 3600;
    const token = signIdCardToken(
      { cid: 'card-1', uid: 'stu-1', n: 'nonce123', exp: futureExp },
      'test_id_secret',
    );

    const decodedRaw = Buffer.from(token.split('.')[0], 'base64url').toString('utf8');
    expect(decodedRaw).not.toContain('Aarav');
    expect(decodedRaw).not.toContain('@campusly.local');

    const ok = verifySignedIdCardToken(token, 'test_id_secret');
    expect(ok).toEqual({
      ok: true,
      payload: { cid: 'card-1', uid: 'stu-1', n: 'nonce123', exp: futureExp },
    });

    const tampered = verifySignedIdCardToken(`${token}x`, 'test_id_secret');
    expect(tampered).toEqual({ ok: false, reason: 'INVALID_SIGNATURE' });

    const expiredToken = signIdCardToken(
      { cid: 'card-1', uid: 'stu-1', n: 'nonce123', exp: Math.floor(Date.now() / 1000) - 60 },
      'test_id_secret',
    );
    expect(verifySignedIdCardToken(expiredToken, 'test_id_secret')).toEqual({
      ok: false,
      reason: 'EXPIRED',
    });
  });

  it('returns VALID for active card and REVOKED when card is revoked', async () => {
    const futureExp = Math.floor(Date.now() / 1000) + 86400;
    const token = signIdCardToken({
      cid: 'card-1',
      uid: 'stu-1',
      n: 'nonce-abc',
      exp: futureExp,
    });

    // Active card -> VALID
    mockPrisma.digitalIdCard.findUnique.mockResolvedValueOnce({
      id: 'card-1',
      userId: 'stu-1',
      cardNumber: 'CMP-ID-2026-AAA111',
      tokenNonce: 'nonce-abc',
      status: DigitalIdStatus.ACTIVE,
      validFrom: new Date(Date.now() - 86400000),
      validUntil: new Date(Date.now() + 86400000),
      revocationReason: null,
      user: {
        id: 'stu-1',
        name: 'Aarav Patel',
        role: Role.STUDENT,
        avatarUrl: null,
        isActive: true,
        department: { code: 'CSE', name: 'Computer Science' },
      },
    });

    const validResult = await verifyPublicIdToken(token);
    expect(validResult.valid).toBe(true);
    expect(validResult.status).toBe('VALID');
    expect(validResult.holder?.name).toBe('Aarav Patel');

    // Revoked card -> fails verification
    mockPrisma.digitalIdCard.findUnique.mockResolvedValueOnce({
      id: 'card-1',
      userId: 'stu-1',
      cardNumber: 'CMP-ID-2026-AAA111',
      tokenNonce: 'nonce-abc',
      status: DigitalIdStatus.REVOKED,
      validFrom: new Date(Date.now() - 86400000),
      validUntil: new Date(Date.now() + 86400000),
      revocationReason: 'Lost phone',
      user: {
        id: 'stu-1',
        name: 'Aarav Patel',
        role: Role.STUDENT,
        avatarUrl: null,
        isActive: true,
        department: { code: 'CSE', name: 'Computer Science' },
      },
    });

    const revokedResult = await verifyPublicIdToken(token);
    expect(revokedResult.valid).toBe(false);
    expect(revokedResult.status).toBe('REVOKED');
  });

  it('prevents non-admin users from revoking ID cards', async () => {
    await expect(
      revokeIdCard(student, 'card-1', { reason: 'Unauthorized attempt' }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
  });
});
