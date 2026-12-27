import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { OutpassStatus, OutpassType, ParentConfirmStatus, Role } from '@prisma/client';
import { prisma } from '../../config/db.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import { notify } from '../notifications/notifications.service.js';
import { assertCanManageHostel, buildCsv, getManagedHostelIds } from '../hostel/hostel.shared.js';

export interface OutpassTokenPayload {
  oid: string; // outpass id
  uid: string; // student id
  n: string; // nonce
  exp: number; // unix seconds
}

export interface ParentConfirmPayload {
  oid: string;
  code: string;
  exp: number;
}

function getOutpassSecret(override?: string): string {
  const secret =
    override?.trim() ||
    process.env.OUTPASS_TOKEN_SECRET?.trim() ||
    process.env.JWT_ACCESS_SECRET?.trim();
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new AppError(
      'OUTPASS_TOKEN_SECRET or JWT_ACCESS_SECRET must be configured in production',
      500,
      'SERVER_CONFIG_ERROR',
    );
  }
  return 'campusly_outpass_dev_secret_change_in_prod';
}

function getParentSecret(override?: string): string {
  const secret =
    override?.trim() ||
    process.env.OUTPASS_PARENT_CONFIRM_SECRET?.trim() ||
    process.env.OUTPASS_TOKEN_SECRET?.trim() ||
    process.env.JWT_ACCESS_SECRET?.trim();
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new AppError(
      'OUTPASS_PARENT_CONFIRM_SECRET must be configured in production',
      500,
      'SERVER_CONFIG_ERROR',
    );
  }
  return 'campusly_parent_confirm_dev_secret_change_in_prod';
}

export function getLateGraceMinutes(): number {
  const raw = Number(process.env.OUTPASS_LATE_GRACE_MINUTES ?? 15);
  return Number.isFinite(raw) && raw >= 0 ? Math.floor(raw) : 15;
}

function signHmacToken<T extends object>(payload: T, secret: string): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyHmacToken<T>(
  token: string,
  secret: string,
  nowMs: number = Date.now(),
): { ok: true; payload: T } | { ok: false; reason: 'MALFORMED' | 'INVALID_SIGNATURE' | 'EXPIRED' } {
  const parts = token.trim().split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { ok: false, reason: 'MALFORMED' };
  }
  const [encoded, sig] = parts;
  const expected = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, reason: 'INVALID_SIGNATURE' };
  }
  let payload: T & { exp?: number };
  try {
    payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T & {
      exp?: number;
    };
  } catch {
    return { ok: false, reason: 'MALFORMED' };
  }
  if (typeof payload.exp !== 'number' || payload.exp * 1000 < nowMs) {
    return { ok: false, reason: 'EXPIRED' };
  }
  return { ok: true, payload };
}

export function signOutpassToken(payload: OutpassTokenPayload, secretOverride?: string): string {
  return signHmacToken(payload, getOutpassSecret(secretOverride));
}

export function verifyOutpassToken(
  token: string,
  secretOverride?: string,
  nowMs: number = Date.now(),
):
  | { ok: true; payload: OutpassTokenPayload }
  | { ok: false; reason: 'MALFORMED' | 'INVALID_SIGNATURE' | 'EXPIRED' } {
  const result = verifyHmacToken<OutpassTokenPayload>(
    token,
    getOutpassSecret(secretOverride),
    nowMs,
  );
  if (!result.ok) return result;
  if (!result.payload.oid || !result.payload.uid || !result.payload.n) {
    return { ok: false, reason: 'MALFORMED' };
  }
  return result;
}

export function signParentConfirmToken(
  payload: ParentConfirmPayload,
  secretOverride?: string,
): string {
  return signHmacToken(payload, getParentSecret(secretOverride));
}

export function verifyParentConfirmToken(
  token: string,
  secretOverride?: string,
  nowMs: number = Date.now(),
) {
  return verifyHmacToken<ParentConfirmPayload>(token, getParentSecret(secretOverride), nowMs);
}

/**
 * Pure helper: returns true if [newFrom, newTo] overlaps [existingFrom, existingTo].
 */
export function hasOutpassOverlap(
  existingFrom: Date,
  existingTo: Date,
  newFrom: Date,
  newTo: Date,
): boolean {
  return newFrom < existingTo && newTo > existingFrom;
}

/**
 * Pure helper: calculates whether a return timestamp exceeds expected return + grace minutes.
 */
export function detectLateReturn(
  expectedReturn: Date,
  actualOrNow: Date,
  graceMinutes: number = getLateGraceMinutes(),
): { isLate: boolean; lateMinutes: number } {
  const deadlineMs = expectedReturn.getTime() + graceMinutes * 60_000;
  const diffMs = actualOrNow.getTime() - deadlineMs;
  if (diffMs <= 0) {
    return { isLate: false, lateMinutes: 0 };
  }
  return { isLate: true, lateMinutes: Math.ceil(diffMs / 60_000) };
}

export async function requestOutpass(
  studentId: string,
  data: {
    type: OutpassType;
    destination: string;
    fromDate: Date;
    toDate: Date;
    reason: string;
    emergencyContact: string;
    parentContact?: string;
  },
) {
  if (data.toDate <= data.fromDate) {
    throw new AppError('Expected return time must be after out time', 400, 'INVALID_DATES');
  }

  const allocation = await prisma.hostelAllocation.findFirst({
    where: { studentId, isActive: true },
    include: { hostel: { select: { id: true, name: true, wardenId: true } } },
  });
  if (!allocation) {
    throw new AppError(
      'You must be allocated to a hostel to request an outpass',
      400,
      'NO_ALLOCATION',
    );
  }

  const activeOutpasses = await prisma.hostelOutpass.findMany({
    where: {
      studentId,
      status: { in: [OutpassStatus.PENDING, OutpassStatus.APPROVED] },
      actualEntryAt: null,
    },
    select: { id: true, fromDate: true, toDate: true },
  });

  const overlapping = activeOutpasses.find((op) =>
    hasOutpassOverlap(op.fromDate, op.toDate, data.fromDate, data.toDate),
  );

  if (overlapping) {
    const autoRejected = await prisma.hostelOutpass.create({
      data: {
        studentId,
        hostelId: allocation.hostelId,
        type: data.type,
        destination: data.destination,
        fromDate: data.fromDate,
        toDate: data.toDate,
        reason: data.reason,
        emergencyContact: data.emergencyContact,
        parentContact: data.parentContact,
        status: OutpassStatus.REJECTED,
        reviewReason: 'Auto-rejected: overlaps with an existing active outpass',
      },
    });
    return { outpass: autoRejected, autoRejected: true };
  }

  const requiresParent = data.type === OutpassType.OVERNIGHT || Boolean(data.parentContact);
  const parentConfirmCode = requiresParent
    ? crypto.randomBytes(3).toString('hex').toUpperCase()
    : null;

  const created = await prisma.hostelOutpass.create({
    data: {
      studentId,
      hostelId: allocation.hostelId,
      type: data.type,
      destination: data.destination,
      fromDate: data.fromDate,
      toDate: data.toDate,
      reason: data.reason,
      emergencyContact: data.emergencyContact,
      parentContact: data.parentContact,
      parentConfirmStatus: requiresParent
        ? ParentConfirmStatus.PENDING
        : ParentConfirmStatus.NOT_REQUIRED,
      parentConfirmCode,
      status: OutpassStatus.PENDING,
    },
    include: {
      hostel: { select: { id: true, name: true } },
    },
  });

  if (allocation.hostel.wardenId) {
    void notify([allocation.hostel.wardenId], {
      type: 'HOSTEL_OUTPASS',
      title: 'New Outpass Request',
      body: `${data.type.replace(/_/g, ' ')} request to ${data.destination} awaiting approval.`,
      link: '/outpass',
      metadata: { outpassId: created.id },
    }).catch(() => {});
  }

  const parentConfirmToken =
    requiresParent && parentConfirmCode
      ? signParentConfirmToken({
          oid: created.id,
          code: parentConfirmCode,
          exp: Math.floor(data.toDate.getTime() / 1000) + 86400,
        })
      : null;

  return {
    outpass: created,
    autoRejected: false,
    parentConfirmToken,
    parentConfirmLink: parentConfirmToken
      ? `/outpass/parent-confirm?token=${encodeURIComponent(parentConfirmToken)}`
      : null,
  };
}

export async function listOutpasses(
  actor: AuthUser,
  filters?: { hostelId?: string; status?: OutpassStatus; lateOnly?: boolean; outToday?: boolean },
) {
  const now = new Date();
  const grace = getLateGraceMinutes();

  let where: Record<string, unknown> = {};
  if (
    actor.role === Role.STUDENT ||
    !([Role.WARDEN, Role.ADMIN, Role.SECURITY] as Role[]).includes(actor.role)
  ) {
    where = { studentId: actor.id };
  } else if (actor.role === Role.WARDEN) {
    const managedIds = await getManagedHostelIds(actor);
    where = {
      hostelId: filters?.hostelId
        ? managedIds.includes(filters.hostelId)
          ? filters.hostelId
          : '__none__'
        : { in: managedIds },
    };
  } else if (filters?.hostelId) {
    where = { hostelId: filters.hostelId };
  }

  if (filters?.status) where.status = filters.status;
  if (filters?.lateOnly) where.isLateReturn = true;
  if (filters?.outToday) {
    where.status = OutpassStatus.APPROVED;
    where.actualExitAt = { not: null };
    where.actualEntryAt = null;
  }

  const rows = await prisma.hostelOutpass.findMany({
    where,
    include: {
      student: {
        select: {
          id: true,
          name: true,
          email: true,
          rollNumber: true,
          year: true,
          department: { select: { code: true, name: true } },
        },
      },
      hostel: { select: { id: true, name: true, wardenId: true } },
      reviewedBy: { select: { id: true, name: true } },
      scanLogs: { orderBy: { scannedAt: 'desc' }, take: 5 },
    },
    orderBy: { createdAt: 'desc' },
    take: 200,
  });

  // Lazily detect active overdue returns and notify warden once
  for (const op of rows) {
    if (op.status === OutpassStatus.APPROVED && op.actualExitAt && !op.actualEntryAt) {
      const check = detectLateReturn(op.toDate, now, grace);
      if (check.isLate && !op.lateNotifiedAt) {
        await prisma.hostelOutpass.update({
          where: { id: op.id },
          data: { isLateReturn: true, lateMinutes: check.lateMinutes, lateNotifiedAt: now },
        });
        op.isLateReturn = true;
        op.lateMinutes = check.lateMinutes;
        if (op.hostel.wardenId) {
          void notify([op.hostel.wardenId], {
            type: 'HOSTEL_OUTPASS_LATE',
            title: 'Late Return Alert',
            body: `${op.student.name} is overdue by ${check.lateMinutes} minutes (${op.destination ?? 'Outpass'}).`,
            link: '/outpass',
            metadata: { outpassId: op.id },
          }).catch(() => {});
        }
      }
    }
  }

  return rows;
}

export async function reviewOutpass(
  actor: AuthUser,
  outpassId: string,
  status: 'APPROVED' | 'REJECTED',
  reviewReason?: string,
) {
  const outpass = await prisma.hostelOutpass.findUnique({ where: { id: outpassId } });
  if (!outpass) throw new AppError('Outpass not found', 404, 'OUTPASS_NOT_FOUND');
  await assertCanManageHostel(actor, outpass.hostelId);
  if (outpass.status !== OutpassStatus.PENDING) {
    throw new AppError('Only pending outpasses can be reviewed', 400, 'INVALID_STATUS');
  }

  const qrNonce = status === 'APPROVED' ? crypto.randomBytes(12).toString('hex') : null;

  const updated = await prisma.hostelOutpass.update({
    where: { id: outpassId },
    data: {
      status,
      reviewReason,
      reviewedById: actor.id,
      ...(qrNonce ? { qrNonce } : {}),
    },
  });

  void notify([outpass.studentId], {
    type: 'HOSTEL_OUTPASS',
    title: `Outpass ${status}`,
    body:
      status === 'APPROVED'
        ? 'Your outpass is approved! Your signed QR pass is ready.'
        : reviewReason || 'Your outpass request was rejected.',
    link: '/outpass',
    metadata: { outpassId },
  }).catch(() => {});

  return updated;
}

export async function getOutpassQr(actor: AuthUser, outpassId: string) {
  const outpass = await prisma.hostelOutpass.findUnique({
    where: { id: outpassId },
    include: {
      student: { select: { id: true, name: true, rollNumber: true } },
      hostel: { select: { id: true, name: true } },
    },
  });
  if (!outpass) throw new AppError('Outpass not found', 404, 'OUTPASS_NOT_FOUND');
  if (
    actor.role !== Role.ADMIN &&
    actor.role !== Role.WARDEN &&
    actor.role !== Role.SECURITY &&
    outpass.studentId !== actor.id
  ) {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }
  if (outpass.status !== OutpassStatus.APPROVED) {
    throw new AppError('QR pass is only available for approved outpasses', 400, 'NOT_APPROVED');
  }

  let nonce = outpass.qrNonce;
  if (!nonce) {
    nonce = crypto.randomBytes(12).toString('hex');
    await prisma.hostelOutpass.update({ where: { id: outpassId }, data: { qrNonce: nonce } });
  }

  const exp = Math.floor(outpass.toDate.getTime() / 1000) + 86400; // valid 24h past expected return for late entry scan
  const token = signOutpassToken({ oid: outpass.id, uid: outpass.studentId, n: nonce, exp });
  const qrDataUrl = await QRCode.toDataURL(token, { width: 280, margin: 2 });

  return {
    outpassId: outpass.id,
    token,
    qrDataUrl,
    expiresAt: new Date(exp * 1000).toISOString(),
    student: outpass.student,
    hostel: outpass.hostel,
    type: outpass.type,
    destination: outpass.destination,
    fromDate: outpass.fromDate,
    toDate: outpass.toDate,
  };
}

export async function verifyOutpassQr(token: string) {
  const verified = verifyOutpassToken(token);
  if (!verified.ok) {
    return { valid: false, reason: verified.reason };
  }
  const outpass = await prisma.hostelOutpass.findUnique({
    where: { id: verified.payload.oid },
    include: {
      student: { select: { id: true, name: true, rollNumber: true, year: true } },
      hostel: { select: { id: true, name: true } },
    },
  });
  if (
    !outpass ||
    outpass.studentId !== verified.payload.uid ||
    outpass.qrNonce !== verified.payload.n
  ) {
    return { valid: false, reason: 'TOKEN_MISMATCH' };
  }
  if (outpass.status !== OutpassStatus.APPROVED) {
    return { valid: false, reason: 'NOT_APPROVED' };
  }
  const lateCheck = detectLateReturn(outpass.toDate, new Date(), getLateGraceMinutes());
  return {
    valid: true,
    outpass: {
      id: outpass.id,
      type: outpass.type,
      destination: outpass.destination,
      fromDate: outpass.fromDate,
      toDate: outpass.toDate,
      actualExitAt: outpass.actualExitAt,
      actualEntryAt: outpass.actualEntryAt,
      parentConfirmStatus: outpass.parentConfirmStatus,
      student: outpass.student,
      hostel: outpass.hostel,
      wouldBeLateOnEntry: !outpass.actualEntryAt && lateCheck.isLate,
      estimatedLateMinutes: lateCheck.lateMinutes,
    },
  };
}

export async function scanOutpass(
  actor: AuthUser,
  data: { token: string; direction: 'EXIT' | 'ENTRY'; note?: string },
) {
  if (actor.role !== Role.SECURITY && actor.role !== Role.WARDEN && actor.role !== Role.ADMIN) {
    throw new AppError(
      'Only security guards, wardens, or admins can scan outpasses',
      403,
      'FORBIDDEN',
    );
  }

  const verified = verifyOutpassToken(data.token);
  if (!verified.ok) {
    throw new AppError(`Invalid QR pass (${verified.reason})`, 400, 'INVALID_QR');
  }

  const outpass = await prisma.hostelOutpass.findUnique({
    where: { id: verified.payload.oid },
    include: {
      student: { select: { id: true, name: true, rollNumber: true } },
      hostel: { select: { id: true, name: true, wardenId: true } },
    },
  });
  if (
    !outpass ||
    outpass.studentId !== verified.payload.uid ||
    outpass.qrNonce !== verified.payload.n ||
    outpass.status !== OutpassStatus.APPROVED
  ) {
    throw new AppError('QR pass is invalid or revoked', 400, 'INVALID_QR');
  }

  const now = new Date();
  let isLate = false;
  let lateMinutes = 0;

  if (data.direction === 'EXIT') {
    if (outpass.actualExitAt) {
      throw new AppError('Exit has already been logged for this outpass', 409, 'ALREADY_EXITED');
    }
    await prisma.$transaction([
      prisma.hostelOutpass.update({
        where: { id: outpass.id },
        data: { actualExitAt: now, exitScannedById: actor.id },
      }),
      prisma.hostelOutpassScanLog.create({
        data: {
          outpassId: outpass.id,
          scannedById: actor.id,
          direction: 'EXIT',
          scannedAt: now,
          note: data.note,
        },
      }),
    ]);
  } else {
    if (!outpass.actualExitAt) {
      throw new AppError('Cannot log entry before exit is recorded', 400, 'EXIT_REQUIRED');
    }
    if (outpass.actualEntryAt) {
      throw new AppError('Entry has already been logged for this outpass', 409, 'ALREADY_ENTERED');
    }
    const lateResult = detectLateReturn(outpass.toDate, now, getLateGraceMinutes());
    isLate = lateResult.isLate;
    lateMinutes = lateResult.lateMinutes;

    await prisma.$transaction([
      prisma.hostelOutpass.update({
        where: { id: outpass.id },
        data: {
          actualEntryAt: now,
          entryScannedById: actor.id,
          isLateReturn: isLate,
          lateMinutes,
          ...(isLate ? { lateNotifiedAt: now } : {}),
        },
      }),
      prisma.hostelOutpassScanLog.create({
        data: {
          outpassId: outpass.id,
          scannedById: actor.id,
          direction: 'ENTRY',
          scannedAt: now,
          isLate,
          lateMinutes,
          note: data.note,
        },
      }),
    ]);

    if (isLate && outpass.hostel.wardenId) {
      void notify([outpass.hostel.wardenId], {
        type: 'HOSTEL_OUTPASS_LATE',
        title: 'Late Return Logged',
        body: `${outpass.student.name} returned ${lateMinutes} minutes late to ${outpass.hostel.name}.`,
        link: '/outpass',
        metadata: { outpassId: outpass.id, lateMinutes },
      }).catch(() => {});
    }
  }

  return {
    outpassId: outpass.id,
    direction: data.direction,
    scannedAt: now,
    isLate,
    lateMinutes,
    student: outpass.student,
    hostel: { id: outpass.hostel.id, name: outpass.hostel.name },
  };
}

export async function confirmParentOutpass(data: {
  token: string;
  code?: string;
  decision: 'CONFIRMED' | 'DECLINED';
}) {
  const verified = verifyParentConfirmToken(data.token);
  if (!verified.ok) {
    throw new AppError(
      `Invalid or expired parent confirmation link (${verified.reason})`,
      400,
      'INVALID_TOKEN',
    );
  }
  const outpass = await prisma.hostelOutpass.findUnique({ where: { id: verified.payload.oid } });
  if (!outpass || outpass.parentConfirmCode !== verified.payload.code) {
    throw new AppError('Confirmation link does not match this outpass', 400, 'TOKEN_MISMATCH');
  }
  if (data.code && data.code.toUpperCase() !== outpass.parentConfirmCode) {
    throw new AppError('Invalid confirmation code', 400, 'INVALID_CODE');
  }

  return prisma.hostelOutpass.update({
    where: { id: outpass.id },
    data: {
      parentConfirmStatus:
        data.decision === 'CONFIRMED'
          ? ParentConfirmStatus.CONFIRMED
          : ParentConfirmStatus.DECLINED,
      parentConfirmedAt: new Date(),
    },
    select: {
      id: true,
      parentConfirmStatus: true,
      parentConfirmedAt: true,
      destination: true,
      fromDate: true,
      toDate: true,
    },
  });
}

export async function getWardenOutpassSummary(actor: AuthUser) {
  if (actor.role !== Role.WARDEN && actor.role !== Role.ADMIN) {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }
  const managedIds = await getManagedHostelIds(actor);
  const scope = { hostelId: { in: managedIds } };

  const [currentlyOut, lateReturns, pendingCount, lateGrouped] = await Promise.all([
    prisma.hostelOutpass.findMany({
      where: {
        ...scope,
        status: OutpassStatus.APPROVED,
        actualExitAt: { not: null },
        actualEntryAt: null,
      },
      include: {
        student: { select: { id: true, name: true, rollNumber: true } },
        hostel: { select: { id: true, name: true } },
      },
      orderBy: { toDate: 'asc' },
    }),
    prisma.hostelOutpass.findMany({
      where: { ...scope, isLateReturn: true },
      include: {
        student: { select: { id: true, name: true, rollNumber: true } },
        hostel: { select: { id: true, name: true } },
      },
      orderBy: { updatedAt: 'desc' },
      take: 50,
    }),
    prisma.hostelOutpass.count({ where: { ...scope, status: OutpassStatus.PENDING } }),
    prisma.hostelOutpass.groupBy({
      by: ['studentId'],
      where: { ...scope, isLateReturn: true },
      _count: { _all: true },
      _sum: { lateMinutes: true },
    }),
  ]);

  const studentIds = lateGrouped.map((g) => g.studentId);
  const students = await prisma.user.findMany({
    where: { id: { in: studentIds } },
    select: { id: true, name: true, rollNumber: true },
  });
  const studentMap = new Map(students.map((s) => [s.id, s]));

  const repeatOffenders = lateGrouped
    .map((g) => ({
      student: studentMap.get(g.studentId) ?? {
        id: g.studentId,
        name: 'Unknown',
        rollNumber: null,
      },
      lateCount: g._count._all,
      totalLateMinutes: g._sum.lateMinutes ?? 0,
    }))
    .sort((a, b) => b.lateCount - a.lateCount || b.totalLateMinutes - a.totalLateMinutes);

  return {
    pendingCount,
    currentlyOutCount: currentlyOut.length,
    lateReturnCount: lateReturns.length,
    currentlyOut,
    lateReturns,
    repeatOffenders,
  };
}

export async function exportOutpassesCsv(actor: AuthUser, hostelId?: string) {
  if (actor.role !== Role.WARDEN && actor.role !== Role.ADMIN) {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }
  const rowsData = await listOutpasses(actor, { hostelId });
  const headers = [
    'ID',
    'Hostel',
    'Student',
    'Roll Number',
    'Type',
    'Destination',
    'Out Time',
    'Expected Return',
    'Actual Exit',
    'Actual Entry',
    'Status',
    'Parent Confirm',
    'Late Return',
    'Late Minutes',
    'Reason',
  ];
  const rows = rowsData.map((o) => [
    o.id,
    o.hostel.name,
    o.student.name,
    o.student.rollNumber ?? '',
    o.type,
    o.destination ?? '',
    o.fromDate.toISOString(),
    o.toDate.toISOString(),
    o.actualExitAt?.toISOString() ?? '',
    o.actualEntryAt?.toISOString() ?? '',
    o.status,
    o.parentConfirmStatus,
    o.isLateReturn ? 'YES' : 'NO',
    o.lateMinutes,
    o.reason,
  ]);
  return {
    filename: `hostel-outpasses-${new Date().toISOString().slice(0, 10)}.csv`,
    csv: buildCsv(headers, rows),
  };
}
