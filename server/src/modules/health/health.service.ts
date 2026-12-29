import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { DayOfWeek, HealthAppointmentStatus, MedicalRecordAuditAction, Role } from '@prisma/client';
import { prisma } from '../../config/db.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import { generateSimplePdf } from '../../utils/pdf.util.js';
import { notify } from '../notifications/notifications.service.js';
import type {
  BookAppointmentInput,
  CreateAvailabilityInput,
  CreateAwarenessInput,
  CreateMedicineInput,
  IssueCertificateInput,
  RescheduleAppointmentInput,
  UpdateHealthProfileInput,
  UpdateMedicineInput,
  UpsertVisitRecordInput,
} from './health.validation.js';

const JS_DAY_TO_ENUM: DayOfWeek[] = [
  DayOfWeek.SUNDAY,
  DayOfWeek.MONDAY,
  DayOfWeek.TUESDAY,
  DayOfWeek.WEDNESDAY,
  DayOfWeek.THURSDAY,
  DayOfWeek.FRIDAY,
  DayOfWeek.SATURDAY,
];

function getCutoffHours(): number {
  const parsed = Number.parseFloat(process.env.HEALTH_CANCEL_CUTOFF_HOURS || '2');
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 2;
}

function assertWithinCutoff(startTime: Date, actionLabel: string): void {
  const cutoffMs = getCutoffHours() * 60 * 60 * 1000;
  if (startTime.getTime() - Date.now() < cutoffMs) {
    throw new AppError(
      `Appointments can only be ${actionLabel} at least ${getCutoffHours()} hours before the start time.`,
      400,
      'CUTOFF_PASSED',
    );
  }
}

export function getEmergencyContacts() {
  return {
    ambulance: process.env.HEALTH_EMERGENCY_AMBULANCE || '108',
    campusHealthDesk: process.env.HEALTH_EMERGENCY_CAMPUS_PHONE || '+91 00000 00000',
    security: process.env.HEALTH_EMERGENCY_SECURITY || '112',
    hours: process.env.HEALTH_CENTRE_HOURS || 'Mon-Sun, 8:00 AM - 10:00 PM (24/7 Emergency)',
    location: 'Campus Health Centre, Ground Floor (Near North Gate)',
  };
}

function getCertSecret(): string {
  const configured =
    process.env.HEALTH_CERT_SECRET?.trim() || process.env.JWT_ACCESS_SECRET?.trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === 'production') {
    throw new AppError(
      'HEALTH_CERT_SECRET or JWT_ACCESS_SECRET must be configured in production',
      500,
      'SERVER_CONFIG_ERROR',
    );
  }
  return 'campusly_health_cert_dev_secret_change_in_prod';
}

export interface MedicalCertTokenPayload {
  cid: string; // certificateId
  num: string; // certificateNumber
  sid: string; // studentId
  n: string; // nonce
  exp: number; // unix seconds
}

export function signCertificateToken(payload: MedicalCertTokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getCertSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyCertificateToken(
  token: string,
):
  | { ok: true; payload: MedicalCertTokenPayload }
  | { ok: false; reason: 'MALFORMED' | 'INVALID_SIGNATURE' } {
  const parts = token.trim().split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { ok: false, reason: 'MALFORMED' };
  }
  const [encoded, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getCertSecret())
    .update(encoded)
    .digest('base64url');

  const bufProvided = Buffer.from(providedSig, 'utf8');
  const bufExpected = Buffer.from(expectedSig, 'utf8');
  if (
    bufProvided.length !== bufExpected.length ||
    !crypto.timingSafeEqual(bufProvided, bufExpected)
  ) {
    return { ok: false, reason: 'INVALID_SIGNATURE' };
  }

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8'),
    ) as MedicalCertTokenPayload;
    if (!payload.cid || !payload.num || !payload.sid || !payload.n) {
      return { ok: false, reason: 'MALFORMED' };
    }
    return { ok: true, payload };
  } catch {
    return { ok: false, reason: 'MALFORMED' };
  }
}

async function logMedicalAudit(params: {
  actorId: string;
  targetType: 'VISIT_RECORD' | 'HEALTH_PROFILE' | 'CERTIFICATE';
  targetId: string;
  studentId: string;
  action: MedicalRecordAuditAction;
  actorRole: Role;
}) {
  await prisma.medicalRecordAuditLog.create({
    data: {
      actorId: params.actorId,
      targetType: params.targetType,
      targetId: params.targetId,
      studentId: params.studentId,
      action: params.action,
      metadata: { role: params.actorRole }, // Strictly NO medical content
    },
  });
}

function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((v) => Number.parseInt(v, 10));
  return h * 60 + m;
}

function formatMinutesToTime(total: number): string {
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

// =============================================================================
// Doctors & Weekly Availability
// =============================================================================

export async function listDoctors() {
  return prisma.user.findMany({
    where: { role: Role.DOCTOR, isActive: true },
    select: {
      id: true,
      name: true,
      email: true,
      designation: true,
      bio: true,
      doctorAvailabilities: {
        where: { isActive: true },
        orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
      },
    },
    orderBy: { name: 'asc' },
  });
}

export async function listMyAvailability(authUser: AuthUser) {
  if (authUser.role !== Role.DOCTOR) {
    throw new AppError('Only doctors can manage availability.', 403, 'FORBIDDEN');
  }
  return prisma.doctorAvailability.findMany({
    where: { doctorId: authUser.id },
    orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
  });
}

export async function createAvailability(authUser: AuthUser, input: CreateAvailabilityInput) {
  if (authUser.role !== Role.DOCTOR) {
    throw new AppError('Only doctors can define weekly availability.', 403, 'FORBIDDEN');
  }
  return prisma.doctorAvailability.create({
    data: {
      doctorId: authUser.id,
      dayOfWeek: input.dayOfWeek,
      startTime: input.startTime,
      endTime: input.endTime,
      slotDurationMinutes: input.slotDurationMinutes,
      room: input.room ?? null,
    },
  });
}

export async function deleteAvailability(authUser: AuthUser, id: string) {
  const existing = await prisma.doctorAvailability.findUnique({ where: { id } });
  if (!existing || existing.doctorId !== authUser.id) {
    throw new AppError('Availability slot not found.', 404, 'NOT_FOUND');
  }
  await prisma.doctorAvailability.delete({ where: { id } });
  return { id, deleted: true };
}

export async function getDoctorSlotsForDate(doctorId: string, dateStr: string) {
  const dayStart = new Date(`${dateStr}T00:00:00.000Z`);
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
  const dayOfWeek = JS_DAY_TO_ENUM[dayStart.getUTCDay()];

  const [windows, bookings] = await Promise.all([
    prisma.doctorAvailability.findMany({
      where: { doctorId, dayOfWeek, isActive: true },
      orderBy: { startTime: 'asc' },
    }),
    prisma.healthAppointment.findMany({
      where: {
        doctorId,
        status: { in: [HealthAppointmentStatus.BOOKED, HealthAppointmentStatus.COMPLETED] },
        startTime: { gte: dayStart, lt: dayEnd },
      },
      select: { startTime: true, endTime: true },
    }),
  ]);

  const nowMs = Date.now();
  const slots: Array<{
    startTime: string;
    endTime: string;
    label: string;
    room: string | null;
    isAvailable: boolean;
  }> = [];

  for (const w of windows) {
    const startMin = parseTimeToMinutes(w.startTime);
    const endMin = parseTimeToMinutes(w.endTime);
    for (let m = startMin; m + w.slotDurationMinutes <= endMin; m += w.slotDurationMinutes) {
      const sDt = new Date(dayStart.getTime() + m * 60 * 1000);
      const eDt = new Date(dayStart.getTime() + (m + w.slotDurationMinutes) * 60 * 1000);
      const overlaps = bookings.some(
        (b) => b.startTime.getTime() < eDt.getTime() && b.endTime.getTime() > sDt.getTime(),
      );
      slots.push({
        startTime: sDt.toISOString(),
        endTime: eDt.toISOString(),
        label: `${formatMinutesToTime(m)} - ${formatMinutesToTime(m + w.slotDurationMinutes)}`,
        room: w.room,
        isAvailable: !overlaps && sDt.getTime() > nowMs,
      });
    }
  }

  return { doctorId, date: dateStr, dayOfWeek, slots };
}

// =============================================================================
// Appointments
// =============================================================================

export async function bookAppointment(authUser: AuthUser, input: BookAppointmentInput) {
  const startDt = new Date(input.startTime);
  const endDt = new Date(input.endTime);
  if (startDt.getTime() <= Date.now()) {
    throw new AppError('Appointment time must be in the future.', 400, 'PAST_SLOT');
  }

  const doctor = await prisma.user.findUnique({
    where: { id: input.doctorId },
    select: { id: true, name: true, role: true, isActive: true },
  });
  if (!doctor || !doctor.isActive || doctor.role !== Role.DOCTOR) {
    throw new AppError('Doctor not found or inactive.', 404, 'DOCTOR_NOT_FOUND');
  }

  const appointment = await prisma.$transaction(async (tx) => {
    const overlap = await tx.healthAppointment.findFirst({
      where: {
        doctorId: doctor.id,
        status: { in: [HealthAppointmentStatus.BOOKED, HealthAppointmentStatus.COMPLETED] },
        startTime: { lt: endDt },
        endTime: { gt: startDt },
      },
    });
    if (overlap) {
      throw new AppError(
        'This appointment slot is already booked. Please choose another time.',
        409,
        'SLOT_ALREADY_BOOKED',
      );
    }

    return tx.healthAppointment.create({
      data: {
        studentId: authUser.id,
        doctorId: doctor.id,
        startTime: startDt,
        endTime: endDt,
        symptomCategory: input.symptomCategory,
        reason: input.reason,
        shareHealthProfile: Boolean(input.shareHealthProfile),
        status: HealthAppointmentStatus.BOOKED,
      },
      include: {
        doctor: { select: { id: true, name: true, designation: true } },
      },
    });
  });

  // Strictly NO medical content (reason/symptoms) in notifications!
  void notify([doctor.id, authUser.id], {
    type: 'SYSTEM',
    title: 'Health Centre appointment confirmed',
    body: `An appointment is scheduled for ${startDt.toISOString().slice(0, 16).replace('T', ' ')} UTC.`,
    link: '/health',
  }).catch(() => {});

  return appointment;
}

export async function listMyAppointments(authUser: AuthUser) {
  if (authUser.role === Role.DOCTOR) {
    return prisma.healthAppointment.findMany({
      where: { doctorId: authUser.id },
      include: {
        student: { select: { id: true, name: true, email: true, rollNumber: true } },
        visitRecord: { select: { id: true, followUpDate: true, createdAt: true } },
      },
      orderBy: { startTime: 'desc' },
    });
  }

  // Students see their own appointments; Admins do NOT see appointment reasons/content
  if (authUser.role === Role.ADMIN) {
    throw new AppError(
      'Admins cannot view individual appointments. Use /health/stats for aggregated data.',
      403,
      'CONFIDENTIAL_ACCESS_DENIED',
    );
  }

  return prisma.healthAppointment.findMany({
    where: { studentId: authUser.id },
    include: {
      doctor: { select: { id: true, name: true, designation: true } },
      visitRecord: { select: { id: true, followUpDate: true, createdAt: true } },
    },
    orderBy: { startTime: 'desc' },
  });
}

export async function cancelAppointment(
  authUser: AuthUser,
  appointmentId: string,
  reason?: string | null,
) {
  const appt = await prisma.healthAppointment.findUnique({ where: { id: appointmentId } });
  if (!appt) throw new AppError('Appointment not found.', 404, 'APPOINTMENT_NOT_FOUND');

  if (appt.studentId !== authUser.id && appt.doctorId !== authUser.id) {
    throw new AppError('Access denied.', 403, 'CONFIDENTIAL_ACCESS_DENIED');
  }
  if (appt.status !== HealthAppointmentStatus.BOOKED) {
    throw new AppError('Only BOOKED appointments can be cancelled.', 400, 'INVALID_STATUS');
  }
  if (authUser.id === appt.studentId) {
    assertWithinCutoff(appt.startTime, 'cancelled');
  }

  const updated = await prisma.healthAppointment.update({
    where: { id: appointmentId },
    data: {
      status: HealthAppointmentStatus.CANCELLED,
      cancelledAt: new Date(),
      cancellationReason: reason ?? null,
    },
  });

  const otherId = authUser.id === appt.studentId ? appt.doctorId : appt.studentId;
  void notify(otherId, {
    type: 'SYSTEM',
    title: 'Health Centre appointment cancelled',
    body: `Your appointment on ${appt.startTime.toISOString().slice(0, 16).replace('T', ' ')} UTC has been cancelled.`,
    link: '/health',
  }).catch(() => {});

  return updated;
}

export async function rescheduleAppointment(
  authUser: AuthUser,
  appointmentId: string,
  input: RescheduleAppointmentInput,
) {
  const startDt = new Date(input.startTime);
  const endDt = new Date(input.endTime);
  if (startDt.getTime() <= Date.now()) {
    throw new AppError('New appointment time must be in the future.', 400, 'PAST_SLOT');
  }

  return prisma.$transaction(async (tx) => {
    const appt = await tx.healthAppointment.findUnique({ where: { id: appointmentId } });
    if (!appt) throw new AppError('Appointment not found.', 404, 'APPOINTMENT_NOT_FOUND');
    if (appt.studentId !== authUser.id && appt.doctorId !== authUser.id) {
      throw new AppError('Access denied.', 403, 'CONFIDENTIAL_ACCESS_DENIED');
    }
    if (appt.status !== HealthAppointmentStatus.BOOKED) {
      throw new AppError('Only BOOKED appointments can be rescheduled.', 400, 'INVALID_STATUS');
    }
    if (authUser.id === appt.studentId) {
      assertWithinCutoff(appt.startTime, 'rescheduled');
    }

    const overlap = await tx.healthAppointment.findFirst({
      where: {
        id: { not: appt.id },
        doctorId: appt.doctorId,
        status: { in: [HealthAppointmentStatus.BOOKED, HealthAppointmentStatus.COMPLETED] },
        startTime: { lt: endDt },
        endTime: { gt: startDt },
      },
    });
    if (overlap) {
      throw new AppError('Target slot is already booked.', 409, 'SLOT_ALREADY_BOOKED');
    }

    return tx.healthAppointment.update({
      where: { id: appointmentId },
      data: { startTime: startDt, endTime: endDt },
      include: { doctor: { select: { id: true, name: true, designation: true } } },
    });
  });
}

// =============================================================================
// Confidential Visit Records (STRICT: treating doctor & student ONLY)
// =============================================================================

export async function getVisitRecord(authUser: AuthUser, appointmentId: string) {
  const appt = await prisma.healthAppointment.findUnique({
    where: { id: appointmentId },
    select: { id: true, doctorId: true, studentId: true },
  });
  if (!appt) throw new AppError('Appointment not found.', 404, 'APPOINTMENT_NOT_FOUND');

  if (authUser.id !== appt.doctorId && authUser.id !== appt.studentId) {
    throw new AppError(
      'Medical visit records are strictly confidential to the treating doctor and patient.',
      403,
      'CONFIDENTIAL_ACCESS_DENIED',
    );
  }

  const record = await prisma.healthVisitRecord.findUnique({
    where: { appointmentId },
    include: {
      doctor: { select: { id: true, name: true, designation: true } },
      student: { select: { id: true, name: true, rollNumber: true } },
    },
  });

  if (record) {
    await logMedicalAudit({
      actorId: authUser.id,
      targetType: 'VISIT_RECORD',
      targetId: record.id,
      studentId: appt.studentId,
      action: MedicalRecordAuditAction.VIEW,
      actorRole: authUser.role,
    });
  }

  return record;
}

export async function upsertVisitRecord(
  authUser: AuthUser,
  appointmentId: string,
  input: UpsertVisitRecordInput,
) {
  const appt = await prisma.healthAppointment.findUnique({
    where: { id: appointmentId },
    select: { id: true, doctorId: true, studentId: true },
  });
  if (!appt) throw new AppError('Appointment not found.', 404, 'APPOINTMENT_NOT_FOUND');

  if (authUser.role !== Role.DOCTOR || authUser.id !== appt.doctorId) {
    throw new AppError(
      'Only the treating doctor may create or update medical visit records.',
      403,
      'CONFIDENTIAL_ACCESS_DENIED',
    );
  }

  const existing = await prisma.healthVisitRecord.findUnique({
    where: { appointmentId },
    select: { id: true },
  });

  const record = await prisma.$transaction(async (tx) => {
    const saved = await tx.healthVisitRecord.upsert({
      where: { appointmentId },
      create: {
        appointmentId,
        studentId: appt.studentId,
        doctorId: appt.doctorId,
        diagnosis: input.diagnosis,
        prescription: input.prescription,
        advice: input.advice ?? null,
        followUpDate: input.followUpDate ? new Date(input.followUpDate) : null,
      },
      update: {
        diagnosis: input.diagnosis,
        prescription: input.prescription,
        advice: input.advice ?? null,
        followUpDate: input.followUpDate ? new Date(input.followUpDate) : null,
      },
    });

    await tx.healthAppointment.update({
      where: { id: appointmentId },
      data: { status: HealthAppointmentStatus.COMPLETED },
    });

    return saved;
  });

  await logMedicalAudit({
    actorId: authUser.id,
    targetType: 'VISIT_RECORD',
    targetId: record.id,
    studentId: appt.studentId,
    action: existing ? MedicalRecordAuditAction.UPDATE : MedicalRecordAuditAction.CREATE,
    actorRole: authUser.role,
  });

  // Generic notification — NO medical content!
  void notify(appt.studentId, {
    type: 'SYSTEM',
    title: 'Visit summary available',
    body: 'Your Health Centre visit record has been updated. Sign in to view it privately.',
    link: '/health',
  }).catch(() => {});

  return record;
}

// =============================================================================
// Student Health Profile (editable by student only; consent-gated for doctor)
// =============================================================================

export async function getMyHealthProfile(authUser: AuthUser) {
  if (authUser.role === Role.ADMIN) {
    throw new AppError(
      'Admins cannot read student health profiles.',
      403,
      'CONFIDENTIAL_ACCESS_DENIED',
    );
  }
  return prisma.studentHealthProfile.findUnique({
    where: { userId: authUser.id },
  });
}

export async function updateMyHealthProfile(authUser: AuthUser, input: UpdateHealthProfileInput) {
  return prisma.studentHealthProfile.upsert({
    where: { userId: authUser.id },
    create: {
      userId: authUser.id,
      ...input,
    },
    update: input,
  });
}

export async function getPatientProfileForAppointment(authUser: AuthUser, appointmentId: string) {
  const appt = await prisma.healthAppointment.findUnique({
    where: { id: appointmentId },
    select: { id: true, doctorId: true, studentId: true, shareHealthProfile: true },
  });
  if (!appt) throw new AppError('Appointment not found.', 404, 'APPOINTMENT_NOT_FOUND');

  if (authUser.id !== appt.doctorId && authUser.id !== appt.studentId) {
    throw new AppError(
      'Access denied to student health profile.',
      403,
      'CONFIDENTIAL_ACCESS_DENIED',
    );
  }

  if (authUser.id === appt.doctorId && !appt.shareHealthProfile) {
    throw new AppError(
      'Student has not granted consent to share their health profile for this appointment.',
      403,
      'CONSENT_REQUIRED',
    );
  }

  const profile = await prisma.studentHealthProfile.findUnique({
    where: { userId: appt.studentId },
  });

  if (profile) {
    await logMedicalAudit({
      actorId: authUser.id,
      targetType: 'HEALTH_PROFILE',
      targetId: profile.id,
      studentId: appt.studentId,
      action: MedicalRecordAuditAction.PROFILE_VIEW,
      actorRole: authUser.role,
    });
  }

  return profile;
}

// =============================================================================
// Medical Leave Certificates (with unique number, QR verification & PDF)
// =============================================================================

export async function issueCertificate(authUser: AuthUser, input: IssueCertificateInput) {
  if (authUser.role !== Role.DOCTOR) {
    throw new AppError('Only doctors can issue medical leave certificates.', 403, 'FORBIDDEN');
  }

  const validFrom = new Date(`${input.validFrom}T00:00:00.000Z`);
  const validUntil = new Date(`${input.validUntil}T23:59:59.999Z`);
  const restDays = Math.max(
    1,
    Math.ceil((validUntil.getTime() - validFrom.getTime()) / (24 * 60 * 60 * 1000)),
  );
  const year = validFrom.getUTCFullYear();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  const certificateNumber = `CMP-MED-${year}-${suffix}`;
  const tokenNonce = crypto.randomBytes(16).toString('hex');

  const cert = await prisma.medicalCertificate.create({
    data: {
      certificateNumber,
      appointmentId: input.appointmentId ?? null,
      visitRecordId: input.visitRecordId ?? null,
      studentId: input.studentId,
      doctorId: authUser.id,
      validFrom,
      validUntil,
      restDays,
      remarks: input.remarks,
      tokenNonce,
    },
    include: {
      student: { select: { id: true, name: true, rollNumber: true } },
      doctor: { select: { id: true, name: true, designation: true } },
    },
  });

  await logMedicalAudit({
    actorId: authUser.id,
    targetType: 'CERTIFICATE',
    targetId: cert.id,
    studentId: cert.studentId,
    action: MedicalRecordAuditAction.CERTIFICATE_ISSUE,
    actorRole: authUser.role,
  });

  void notify(cert.studentId, {
    type: 'SYSTEM',
    title: 'Medical leave certificate issued',
    body: `Certificate ${cert.certificateNumber} is ready to download from the Health Centre.`,
    link: '/health',
  }).catch(() => {});

  return cert;
}

export async function listMyCertificates(authUser: AuthUser) {
  if (authUser.role === Role.DOCTOR) {
    return prisma.medicalCertificate.findMany({
      where: { doctorId: authUser.id },
      include: { student: { select: { id: true, name: true, rollNumber: true } } },
      orderBy: { issuedAt: 'desc' },
    });
  }
  return prisma.medicalCertificate.findMany({
    where: { studentId: authUser.id },
    include: { doctor: { select: { id: true, name: true, designation: true } } },
    orderBy: { issuedAt: 'desc' },
  });
}

export async function generateCertificatePdf(authUser: AuthUser, certId: string) {
  const cert = await prisma.medicalCertificate.findUnique({
    where: { id: certId },
    include: {
      student: { select: { id: true, name: true, rollNumber: true, enrollmentNumber: true } },
      doctor: { select: { id: true, name: true, designation: true } },
    },
  });
  if (!cert) throw new AppError('Certificate not found.', 404, 'CERT_NOT_FOUND');

  if (authUser.id !== cert.studentId && authUser.id !== cert.doctorId) {
    throw new AppError('Access denied to this certificate.', 403, 'CONFIDENTIAL_ACCESS_DENIED');
  }

  const token = signCertificateToken({
    cid: cert.id,
    num: cert.certificateNumber,
    sid: cert.studentId,
    n: cert.tokenNonce,
    exp: Math.floor(cert.validUntil.getTime() / 1000) + 365 * 24 * 3600,
  });

  await logMedicalAudit({
    actorId: authUser.id,
    targetType: 'CERTIFICATE',
    targetId: cert.id,
    studentId: cert.studentId,
    action: MedicalRecordAuditAction.CERTIFICATE_VIEW,
    actorRole: authUser.role,
  });

  const pdfBuffer = generateSimplePdf({
    title: 'MEDICAL LEAVE CERTIFICATE',
    subtitle: `Certificate No: ${cert.certificateNumber}`,
    institution: 'CAMPUSLY HEALTH CENTRE',
    badge: cert.isRevoked ? 'REVOKED' : 'VERIFIED',
    metadata: [
      { label: 'Student Name', value: cert.student.name },
      {
        label: 'Roll Number',
        value: cert.student.rollNumber || cert.student.enrollmentNumber || 'N/A',
      },
      { label: 'Issued By', value: cert.doctor.name },
      { label: 'Designation', value: cert.doctor.designation || 'Campus Physician' },
      { label: 'Valid From', value: cert.validFrom.toISOString().slice(0, 10) },
      { label: 'Valid Until', value: cert.validUntil.toISOString().slice(0, 10) },
      { label: 'Rest Days', value: `${cert.restDays} day(s)` },
      { label: 'Issued Date', value: cert.issuedAt.toISOString().slice(0, 10) },
    ],
    summaryLines: [
      { label: 'Remarks', value: cert.remarks.slice(0, 32) },
      { label: 'QR Verify Token', value: `${token.slice(0, 22)}...`, highlight: true },
    ],
    footerNote: `Verify online at /health/certificates/verify?token=${token.slice(0, 36)}... (No diagnosis disclosed)`,
  });

  return { pdfBuffer, fileName: `${cert.certificateNumber}.pdf`, token };
}

export async function getCertificateQr(authUser: AuthUser, certId: string) {
  const cert = await prisma.medicalCertificate.findUnique({ where: { id: certId } });
  if (!cert) throw new AppError('Certificate not found.', 404, 'CERT_NOT_FOUND');
  if (authUser.id !== cert.studentId && authUser.id !== cert.doctorId) {
    throw new AppError('Access denied.', 403, 'CONFIDENTIAL_ACCESS_DENIED');
  }

  const token = signCertificateToken({
    cid: cert.id,
    num: cert.certificateNumber,
    sid: cert.studentId,
    n: cert.tokenNonce,
    exp: Math.floor(cert.validUntil.getTime() / 1000) + 365 * 24 * 3600,
  });

  const clientUrl = (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/$/, '');
  const verifyUrl = `${clientUrl}/health/verify?token=${encodeURIComponent(token)}`;
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
    width: 220,
    margin: 1,
    errorCorrectionLevel: 'M',
  });

  return { certificateNumber: cert.certificateNumber, token, verifyUrl, qrDataUrl };
}

export async function verifyCertificatePublic(token: string) {
  const parsed = verifyCertificateToken(token);
  if (!parsed.ok) {
    return { valid: false, reason: parsed.reason };
  }

  const cert = await prisma.medicalCertificate.findUnique({
    where: { id: parsed.payload.cid },
    include: {
      student: { select: { name: true, rollNumber: true } },
      doctor: { select: { name: true, designation: true } },
    },
  });

  if (
    !cert ||
    cert.tokenNonce !== parsed.payload.n ||
    cert.certificateNumber !== parsed.payload.num
  ) {
    return { valid: false, reason: 'NOT_FOUND' };
  }

  if (cert.isRevoked) {
    return {
      valid: false,
      reason: 'REVOKED',
      certificateNumber: cert.certificateNumber,
    };
  }

  return {
    valid: true,
    certificateNumber: cert.certificateNumber,
    studentName: cert.student.name,
    studentRollNumber: cert.student.rollNumber,
    doctorName: cert.doctor.name,
    doctorDesignation: cert.doctor.designation || 'Campus Physician',
    validFrom: cert.validFrom.toISOString().slice(0, 10),
    validUntil: cert.validUntil.toISOString().slice(0, 10),
    restDays: cert.restDays,
    issuedAt: cert.issuedAt.toISOString().slice(0, 10),
  };
}

// =============================================================================
// Medicine Stock (DOCTOR or ADMIN)
// =============================================================================

export async function listMedicines() {
  const items = await prisma.medicineStock.findMany({
    orderBy: [{ category: 'asc' }, { name: 'asc' }],
  });
  return items.map((item) => ({
    ...item,
    isLowStock: item.quantity <= item.lowStockThreshold,
  }));
}

export async function createMedicine(actor: AuthUser, input: CreateMedicineInput) {
  const item = await prisma.medicineStock.create({
    data: {
      name: input.name,
      category: input.category,
      unit: input.unit,
      quantity: input.quantity,
      lowStockThreshold: input.lowStockThreshold,
      batchNumber: input.batchNumber ?? null,
      expiryDate: input.expiryDate ? new Date(input.expiryDate) : null,
      updatedById: actor.id,
    },
  });
  return { ...item, isLowStock: item.quantity <= item.lowStockThreshold };
}

export async function updateMedicine(actor: AuthUser, id: string, input: UpdateMedicineInput) {
  const existing = await prisma.medicineStock.findUnique({ where: { id } });
  if (!existing) throw new AppError('Medicine not found.', 404, 'MEDICINE_NOT_FOUND');

  const item = await prisma.medicineStock.update({
    where: { id },
    data: {
      ...input,
      expiryDate:
        input.expiryDate === undefined
          ? existing.expiryDate
          : input.expiryDate
            ? new Date(input.expiryDate)
            : null,
      updatedById: actor.id,
    },
  });
  return { ...item, isLowStock: item.quantity <= item.lowStockThreshold };
}

// =============================================================================
// Health Awareness Posts & Admin Aggregated Statistics (NO medical content)
// =============================================================================

export async function listAwarenessPosts() {
  return prisma.healthAwarenessPost.findMany({
    where: { isPublished: true },
    include: { author: { select: { id: true, name: true, role: true } } },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
}

export async function createAwarenessPost(actor: AuthUser, input: CreateAwarenessInput) {
  const post = await prisma.healthAwarenessPost.create({
    data: {
      type: input.type,
      title: input.title,
      content: input.content,
      eventDate: input.eventDate ? new Date(input.eventDate) : null,
      location: input.location ?? null,
      isPublished: input.isPublished ?? true,
      authorId: actor.id,
    },
    include: { author: { select: { id: true, name: true, role: true } } },
  });

  if (post.isPublished) {
    const students = await prisma.user.findMany({
      where: { role: Role.STUDENT, isActive: true },
      select: { id: true },
    });
    void notify(
      students.map((s) => s.id),
      {
        type: 'NOTICE',
        title: `Health Centre: ${post.title}`,
        body: post.content.slice(0, 140),
        link: '/health',
      },
    ).catch(() => {});
  }

  return post;
}

export async function getAggregatedHealthStats() {
  const [byStatus, byCategory, totalDoctors, totalCertificates, medicines, auditLogCount] =
    await Promise.all([
      prisma.healthAppointment.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.healthAppointment.groupBy({ by: ['symptomCategory'], _count: { _all: true } }),
      prisma.user.count({ where: { role: Role.DOCTOR, isActive: true } }),
      prisma.medicalCertificate.count(),
      prisma.medicineStock.findMany({ select: { quantity: true, lowStockThreshold: true } }),
      prisma.medicalRecordAuditLog.count(),
    ]);

  const lowStockCount = medicines.filter((m) => m.quantity <= m.lowStockThreshold).length;

  return {
    appointmentsByStatus: byStatus.map((r) => ({ status: r.status, count: r._count._all })),
    appointmentsByCategory: byCategory.map((r) => ({
      category: r.symptomCategory,
      count: r._count._all,
    })),
    totalDoctors,
    totalCertificates,
    totalMedicines: medicines.length,
    lowStockCount,
    auditLogCount,
  };
}
