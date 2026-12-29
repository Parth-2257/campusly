import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Role } from '@prisma/client';

const mockPrisma = {
  healthAppointment: {
    findUnique: vi.fn(),
  },
  healthVisitRecord: {
    findUnique: vi.fn(),
    upsert: vi.fn(),
  },
  studentHealthProfile: {
    findUnique: vi.fn(),
  },
  medicalCertificate: {
    findUnique: vi.fn(),
  },
  medicalRecordAuditLog: {
    create: vi.fn(),
  },
  $transaction: vi.fn(async (cb: (tx: typeof mockPrisma) => Promise<unknown>) => cb(mockPrisma)),
};

vi.mock('../../config/db.js', () => ({ prisma: mockPrisma }));
vi.mock('../notifications/notifications.service.js', () => ({
  notify: vi.fn(async () => ({ createdCount: 1, pushedCount: 0 })),
}));

const {
  getPatientProfileForAppointment,
  getVisitRecord,
  signCertificateToken,
  upsertVisitRecord,
  verifyCertificatePublic,
} = await import('./health.service.js');

const student = { id: 'stu-1', email: 's1@campusly.local', role: Role.STUDENT };
const doctor = { id: 'doc-1', email: 'doc1@campusly.local', role: Role.DOCTOR };
const otherDoctor = { id: 'doc-2', email: 'doc2@campusly.local', role: Role.DOCTOR };
const admin = { id: 'adm-1', email: 'admin@campusly.local', role: Role.ADMIN };

describe('health centre confidentiality and certificate verification', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('blocks admins and other doctors from reading or writing visit records', async () => {
    mockPrisma.healthAppointment.findUnique.mockResolvedValue({
      id: 'appt-1',
      doctorId: doctor.id,
      studentId: student.id,
    });

    await expect(getVisitRecord(admin, 'appt-1')).rejects.toMatchObject({
      statusCode: 403,
      code: 'CONFIDENTIAL_ACCESS_DENIED',
    });
    await expect(getVisitRecord(otherDoctor, 'appt-1')).rejects.toMatchObject({
      statusCode: 403,
      code: 'CONFIDENTIAL_ACCESS_DENIED',
    });
    await expect(
      upsertVisitRecord(admin, 'appt-1', { diagnosis: 'x', prescription: 'y' }),
    ).rejects.toMatchObject({
      statusCode: 403,
      code: 'CONFIDENTIAL_ACCESS_DENIED',
    });

    mockPrisma.healthVisitRecord.findUnique.mockResolvedValue({
      id: 'rec-1',
      diagnosis: 'Seasonal flu',
      prescription: 'Rest and fluids',
    });

    const docView = await getVisitRecord(doctor, 'appt-1');
    expect(docView?.diagnosis).toBe('Seasonal flu');
    expect(mockPrisma.medicalRecordAuditLog.create).toHaveBeenCalledTimes(1);

    const stuView = await getVisitRecord(student, 'appt-1');
    expect(stuView?.diagnosis).toBe('Seasonal flu');
    expect(mockPrisma.medicalRecordAuditLog.create).toHaveBeenCalledTimes(2);
  });

  it('blocks doctor from reading student health profile without explicit consent', async () => {
    mockPrisma.healthAppointment.findUnique.mockResolvedValue({
      id: 'appt-1',
      doctorId: doctor.id,
      studentId: student.id,
      shareHealthProfile: false,
    });

    await expect(getPatientProfileForAppointment(doctor, 'appt-1')).rejects.toMatchObject({
      statusCode: 403,
      code: 'CONSENT_REQUIRED',
    });
  });

  it('verifies valid signed medical certificates and rejects tampered tokens', async () => {
    const token = signCertificateToken({
      cid: 'cert-1',
      num: 'CMP-MED-2026-ABC123',
      sid: student.id,
      n: 'nonce-123',
      exp: Math.floor(Date.now() / 1000) + 86400,
    });

    mockPrisma.medicalCertificate.findUnique.mockResolvedValue({
      id: 'cert-1',
      certificateNumber: 'CMP-MED-2026-ABC123',
      tokenNonce: 'nonce-123',
      isRevoked: false,
      validFrom: new Date('2026-12-28'),
      validUntil: new Date('2026-12-30'),
      restDays: 2,
      issuedAt: new Date('2026-12-28'),
      student: { name: 'Aarav Patel', rollNumber: 'CS21001' },
      doctor: { name: 'Dr. Kavita Sharma', designation: 'Campus Physician' },
    });

    const validRes = await verifyCertificatePublic(token);
    expect(validRes.valid).toBe(true);
    expect(validRes.certificateNumber).toBe('CMP-MED-2026-ABC123');
    expect(JSON.stringify(validRes)).not.toContain('diagnosis');

    const badRes = await verifyCertificatePublic(`${token.slice(0, -2)}zz`);
    expect(badRes.valid).toBe(false);
    expect(badRes.reason).toBe('INVALID_SIGNATURE');
  });
});
