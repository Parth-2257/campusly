import crypto from 'node:crypto';
import QRCode from 'qrcode';
import {
  GateDirection,
  GateLogEntityType,
  Role,
  VisitorRequestStatus,
  type Prisma,
} from '@prisma/client';
import { prisma } from '../../config/db.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import { registerScheduledJob } from '../../utils/jobRunner.util.js';
import { notify } from '../notifications/notifications.service.js';
import type {
  CreateBlacklistInput,
  CreateVisitorInput,
  GateActionInput,
  ListVisitorsQuery,
  ReviewVisitorInput,
  WalkInVisitorInput,
} from './visitors.validation.js';

export interface VisitorTokenPayload {
  vid: string;
  sc: string;
  n: string;
  exp: number;
}

function getVisitorQrSecret(override?: string): string {
  const secret =
    override?.trim() ||
    process.env.VISITOR_QR_SECRET?.trim() ||
    process.env.JWT_ACCESS_SECRET?.trim();
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new AppError(
      'VISITOR_QR_SECRET or JWT_ACCESS_SECRET must be configured in production',
      500,
      'SERVER_CONFIG_ERROR',
    );
  }
  return 'campusly_visitor_dev_secret_change_in_prod';
}

export function getVisitorRetentionDays(): number {
  const raw = Number(process.env.VISITOR_RETENTION_DAYS ?? 90);
  return Number.isFinite(raw) && raw >= 1 ? Math.floor(raw) : 90;
}

export function normalizePhone(phone: string): string {
  return phone.replace(/[^\d+]/g, '').trim();
}

export function generateShortCode(): string {
  return `VP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

export function signVisitorToken(payload: VisitorTokenPayload, secretOverride?: string): string {
  const secret = getVisitorQrSecret(secretOverride);
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyVisitorToken(
  token: string,
  secretOverride?: string,
  nowMs: number = Date.now(),
):
  | { ok: true; payload: VisitorTokenPayload }
  | { ok: false; reason: 'MALFORMED' | 'INVALID_SIGNATURE' | 'EXPIRED' } {
  const secret = getVisitorQrSecret(secretOverride);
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
  let payload: VisitorTokenPayload;
  try {
    payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as VisitorTokenPayload;
  } catch {
    return { ok: false, reason: 'MALFORMED' };
  }
  if (!payload.vid || !payload.sc || !payload.n || typeof payload.exp !== 'number') {
    return { ok: false, reason: 'MALFORMED' };
  }
  if (payload.exp * 1000 < nowMs) {
    return { ok: false, reason: 'EXPIRED' };
  }
  return { ok: true, payload };
}

function canSeeVisitorPhone(user: AuthUser, hostId: string): boolean {
  return user.role === Role.SECURITY || user.role === Role.ADMIN || user.id === hostId;
}

function sanitizeVisitorPass<
  T extends { hostId: string; visitorPhone: string; windowEnd: Date; status: VisitorRequestStatus },
>(pass: T, viewer: AuthUser) {
  const isOverstay =
    pass.status === VisitorRequestStatus.CHECKED_IN && pass.windowEnd.getTime() < Date.now();
  const isExpired =
    pass.status === VisitorRequestStatus.APPROVED && pass.windowEnd.getTime() < Date.now();
  return {
    ...pass,
    visitorPhone: canSeeVisitorPhone(viewer, pass.hostId) ? pass.visitorPhone : 'Hidden',
    isOverstay,
    isExpired,
  };
}

async function assertNotBlacklisted(phone: string) {
  const normalized = normalizePhone(phone);
  const entry = await prisma.visitorBlacklist.findFirst({
    where: { phone: normalized, isActive: true },
  });
  if (entry) {
    throw new AppError(`Visitor is blacklisted: ${entry.reason}`, 403, 'BLACKLISTED_VISITOR');
  }
}

export async function createPreRegisteredVisitor(user: AuthUser, input: CreateVisitorInput) {
  const start = new Date(input.windowStart);
  const end = new Date(input.windowEnd);
  if (end <= start) {
    throw new AppError('windowEnd must be after windowStart', 400, 'INVALID_TIME_WINDOW');
  }

  const normalizedPhone = normalizePhone(input.visitorPhone);
  await assertNotBlacklisted(normalizedPhone);

  const needsWarden = input.isHostelVisit;
  const status = needsWarden ? VisitorRequestStatus.PENDING_WARDEN : VisitorRequestStatus.APPROVED;
  const shortCode = generateShortCode();
  const tokenNonce = needsWarden ? null : crypto.randomBytes(12).toString('hex');

  const pass = await prisma.visitorPass.create({
    data: {
      hostId: user.id,
      registeredById: user.id,
      isWalkIn: false,
      isHostelVisit: input.isHostelVisit,
      visitorName: input.visitorName,
      visitorPhone: normalizedPhone,
      purpose: input.purpose,
      visitDate: new Date(input.visitDate),
      windowStart: start,
      windowEnd: end,
      peopleCount: input.peopleCount,
      vehicleNumber: input.vehicleNumber?.toUpperCase() || null,
      shortCode,
      tokenNonce,
      status,
      hostApprovedById: user.id,
      hostApprovedAt: new Date(),
    },
    include: {
      host: { select: { id: true, name: true, email: true, role: true } },
    },
  });

  if (needsWarden) {
    const wardens = await prisma.user.findMany({
      where: { role: Role.WARDEN, isActive: true },
      select: { id: true },
    });
    if (wardens.length > 0) {
      void notify(
        wardens.map((w) => w.id),
        {
          type: 'VISITOR',
          title: 'Hostel visitor approval needed',
          body: `${pass.host.name} pre-registered ${input.visitorName} for a hostel visit.`,
          link: '/visitors',
        },
      ).catch(() => {});
    }
  }

  return sanitizeVisitorPass(pass, user);
}

export async function createWalkInVisitor(actor: AuthUser, input: WalkInVisitorInput) {
  if (actor.role !== Role.SECURITY && actor.role !== Role.ADMIN) {
    throw new AppError('Only security or admin can register walk-in visitors', 403, 'FORBIDDEN');
  }

  const start = new Date(input.windowStart);
  const end = new Date(input.windowEnd);
  if (end <= start) {
    throw new AppError('windowEnd must be after windowStart', 400, 'INVALID_TIME_WINDOW');
  }

  const normalizedPhone = normalizePhone(input.visitorPhone);
  await assertNotBlacklisted(normalizedPhone);

  let host = null;
  if (input.hostId) {
    host = await prisma.user.findUnique({ where: { id: input.hostId } });
  } else if (input.hostEmail) {
    host = await prisma.user.findUnique({ where: { email: input.hostEmail.toLowerCase() } });
  }
  if (!host || !host.isActive) {
    throw new AppError('Host user not found or inactive', 404, 'HOST_NOT_FOUND');
  }

  const pass = await prisma.visitorPass.create({
    data: {
      hostId: host.id,
      registeredById: actor.id,
      isWalkIn: true,
      isHostelVisit: input.isHostelVisit,
      visitorName: input.visitorName,
      visitorPhone: normalizedPhone,
      purpose: input.purpose,
      visitDate: new Date(input.visitDate),
      windowStart: start,
      windowEnd: end,
      peopleCount: input.peopleCount,
      vehicleNumber: input.vehicleNumber?.toUpperCase() || null,
      shortCode: generateShortCode(),
      status: VisitorRequestStatus.PENDING_HOST,
    },
    include: {
      host: { select: { id: true, name: true, email: true, role: true } },
    },
  });

  void notify([host.id], {
    type: 'VISITOR',
    title: 'Walk-in visitor at gate',
    body: `${input.visitorName} (${input.peopleCount} person(s)) is at ${input.gateName} to see you: "${input.purpose}". Please approve or reject.`,
    link: '/visitors',
    metadata: { visitorPassId: pass.id },
  }).catch(() => {});

  return sanitizeVisitorPass(pass, actor);
}

export async function hostReviewVisitor(user: AuthUser, id: string, input: ReviewVisitorInput) {
  const pass = await prisma.visitorPass.findUnique({ where: { id } });
  if (!pass) throw new AppError('Visitor pass not found', 404, 'NOT_FOUND');
  if (pass.hostId !== user.id && user.role !== Role.ADMIN) {
    throw new AppError('Only the host or admin can review this request', 403, 'FORBIDDEN');
  }
  if (pass.status !== VisitorRequestStatus.PENDING_HOST) {
    throw new AppError(`Pass is already ${pass.status}`, 400, 'INVALID_STATUS');
  }

  if (input.decision === 'REJECT') {
    const rejected = await prisma.visitorPass.update({
      where: { id },
      data: {
        status: VisitorRequestStatus.REJECTED,
        rejectionReason: input.rejectionReason || 'Rejected by host',
        hostApprovedById: user.id,
        hostApprovedAt: new Date(),
      },
    });
    return sanitizeVisitorPass(rejected, user);
  }

  const nextStatus = pass.isHostelVisit
    ? VisitorRequestStatus.PENDING_WARDEN
    : VisitorRequestStatus.APPROVED;
  const tokenNonce = pass.isHostelVisit ? null : crypto.randomBytes(12).toString('hex');

  const updated = await prisma.visitorPass.update({
    where: { id },
    data: {
      status: nextStatus,
      tokenNonce,
      hostApprovedById: user.id,
      hostApprovedAt: new Date(),
    },
  });

  if (pass.isHostelVisit) {
    const wardens = await prisma.user.findMany({
      where: { role: Role.WARDEN, isActive: true },
      select: { id: true },
    });
    if (wardens.length > 0) {
      void notify(
        wardens.map((w) => w.id),
        {
          type: 'VISITOR',
          title: 'Hostel visitor awaiting warden approval',
          body: `${pass.visitorName} was approved by host and needs warden approval.`,
          link: '/visitors',
        },
      ).catch(() => {});
    }
  } else if (pass.isWalkIn) {
    const securityUsers = await prisma.user.findMany({
      where: { role: Role.SECURITY, isActive: true },
      select: { id: true },
    });
    if (securityUsers.length > 0) {
      void notify(
        securityUsers.map((s) => s.id),
        {
          type: 'VISITOR',
          title: 'Walk-in visitor approved',
          body: `${pass.visitorName} (${pass.shortCode}) was approved by host.`,
          link: '/visitors',
        },
      ).catch(() => {});
    }
  }

  return sanitizeVisitorPass(updated, user);
}

export async function wardenReviewVisitor(user: AuthUser, id: string, input: ReviewVisitorInput) {
  if (user.role !== Role.WARDEN && user.role !== Role.ADMIN) {
    throw new AppError('Only warden or admin can review hostel visitors', 403, 'FORBIDDEN');
  }
  const pass = await prisma.visitorPass.findUnique({ where: { id } });
  if (!pass) throw new AppError('Visitor pass not found', 404, 'NOT_FOUND');
  if (pass.status !== VisitorRequestStatus.PENDING_WARDEN) {
    throw new AppError(`Pass is already ${pass.status}`, 400, 'INVALID_STATUS');
  }

  if (input.decision === 'REJECT') {
    const rejected = await prisma.visitorPass.update({
      where: { id },
      data: {
        status: VisitorRequestStatus.REJECTED,
        rejectionReason: input.rejectionReason || 'Rejected by warden',
        wardenApprovedById: user.id,
        wardenApprovedAt: new Date(),
      },
    });
    void notify([pass.hostId], {
      type: 'VISITOR',
      title: 'Hostel visitor rejected',
      body: `Warden rejected visitor pass for ${pass.visitorName}.`,
      link: '/visitors',
    }).catch(() => {});
    return sanitizeVisitorPass(rejected, user);
  }

  const approved = await prisma.visitorPass.update({
    where: { id },
    data: {
      status: VisitorRequestStatus.APPROVED,
      tokenNonce: crypto.randomBytes(12).toString('hex'),
      wardenApprovedById: user.id,
      wardenApprovedAt: new Date(),
    },
  });

  void notify([pass.hostId], {
    type: 'VISITOR',
    title: 'Hostel visitor approved',
    body: `Warden approved visitor pass ${pass.shortCode} for ${pass.visitorName}.`,
    link: '/visitors',
  }).catch(() => {});

  return sanitizeVisitorPass(approved, user);
}

export async function getVisitorQr(user: AuthUser, id: string) {
  const pass = await prisma.visitorPass.findUnique({
    where: { id },
    include: {
      host: { select: { id: true, name: true, email: true } },
    },
  });
  if (!pass) throw new AppError('Visitor pass not found', 404, 'NOT_FOUND');
  if (
    pass.hostId !== user.id &&
    user.role !== Role.SECURITY &&
    user.role !== Role.ADMIN &&
    user.role !== Role.WARDEN
  ) {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }
  if (!pass.tokenNonce || pass.status === VisitorRequestStatus.REJECTED) {
    throw new AppError('QR pass is only available for approved visits', 400, 'NOT_APPROVED');
  }

  const token = signVisitorToken({
    vid: pass.id,
    sc: pass.shortCode,
    n: pass.tokenNonce,
    exp: Math.floor(pass.windowEnd.getTime() / 1000),
  });
  const qrDataUrl = await QRCode.toDataURL(token, { width: 260, margin: 1 });
  return {
    id: pass.id,
    shortCode: pass.shortCode,
    token,
    qrDataUrl,
    visitorName: pass.visitorName,
    purpose: pass.purpose,
    windowStart: pass.windowStart,
    windowEnd: pass.windowEnd,
    host: pass.host,
  };
}

export async function verifyVisitorCodeOrToken(actor: AuthUser, codeOrToken: string) {
  if (actor.role !== Role.SECURITY && actor.role !== Role.WARDEN && actor.role !== Role.ADMIN) {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }

  const trimmed = codeOrToken.trim();
  let pass = null;

  if (trimmed.includes('.')) {
    const verified = verifyVisitorToken(trimmed);
    if (!verified.ok) {
      return { valid: false, reason: verified.reason, pass: null };
    }
    pass = await prisma.visitorPass.findUnique({
      where: { id: verified.payload.vid },
      include: {
        host: { select: { id: true, name: true, email: true, role: true, phone: true } },
      },
    });
    if (!pass || pass.tokenNonce !== verified.payload.n) {
      return { valid: false, reason: 'TOKEN_REVOKED', pass: null };
    }
  } else {
    pass = await prisma.visitorPass.findUnique({
      where: { shortCode: trimmed.toUpperCase() },
      include: {
        host: { select: { id: true, name: true, email: true, role: true, phone: true } },
      },
    });
    if (!pass) {
      return { valid: false, reason: 'NOT_FOUND', pass: null };
    }
  }

  const blacklisted = await prisma.visitorBlacklist.findFirst({
    where: { phone: pass.visitorPhone, isActive: true },
  });
  const isExpired =
    pass.windowEnd.getTime() < Date.now() && pass.status === VisitorRequestStatus.APPROVED;
  const isOverstay =
    pass.status === VisitorRequestStatus.CHECKED_IN && pass.windowEnd.getTime() < Date.now();

  return {
    valid:
      !blacklisted &&
      !isExpired &&
      (pass.status === VisitorRequestStatus.APPROVED ||
        pass.status === VisitorRequestStatus.CHECKED_IN),
    blacklisted: blacklisted ? { reason: blacklisted.reason } : null,
    isExpired,
    isOverstay,
    pass: sanitizeVisitorPass(pass, actor),
  };
}

export async function checkInVisitor(actor: AuthUser, id: string, input: GateActionInput) {
  if (actor.role !== Role.SECURITY && actor.role !== Role.ADMIN) {
    throw new AppError('Only security or admin can check in visitors', 403, 'FORBIDDEN');
  }
  const pass = await prisma.visitorPass.findUnique({ where: { id } });
  if (!pass) throw new AppError('Visitor pass not found', 404, 'NOT_FOUND');

  await assertNotBlacklisted(pass.visitorPhone);

  if (pass.status !== VisitorRequestStatus.APPROVED) {
    throw new AppError(`Cannot check in pass with status ${pass.status}`, 400, 'INVALID_STATUS');
  }
  if (pass.windowEnd.getTime() < Date.now()) {
    await prisma.visitorPass.update({
      where: { id },
      data: { status: VisitorRequestStatus.EXPIRED },
    });
    throw new AppError('Visitor pass has expired', 400, 'PASS_EXPIRED');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const p = await tx.visitorPass.update({
      where: { id },
      data: {
        status: VisitorRequestStatus.CHECKED_IN,
        entryTime: new Date(),
        checkedInById: actor.id,
      },
      include: {
        host: { select: { id: true, name: true, email: true } },
      },
    });
    await tx.gateLog.create({
      data: {
        gateName: input.gateName,
        entityType: GateLogEntityType.VISITOR,
        direction: GateDirection.ENTRY,
        subjectName: pass.visitorName,
        identifier: pass.shortCode,
        visitorPassId: pass.id,
        loggedById: actor.id,
        notes: input.notes ?? `Host: ${p.host.name}`,
      },
    });
    return p;
  });

  void notify([pass.hostId], {
    type: 'VISITOR',
    title: 'Visitor checked in',
    body: `${pass.visitorName} has arrived at ${input.gateName}.`,
    link: '/visitors',
  }).catch(() => {});

  return sanitizeVisitorPass(updated, actor);
}

export async function checkOutVisitor(actor: AuthUser, id: string, input: GateActionInput) {
  if (actor.role !== Role.SECURITY && actor.role !== Role.ADMIN) {
    throw new AppError('Only security or admin can check out visitors', 403, 'FORBIDDEN');
  }
  const pass = await prisma.visitorPass.findUnique({ where: { id } });
  if (!pass) throw new AppError('Visitor pass not found', 404, 'NOT_FOUND');
  if (pass.status !== VisitorRequestStatus.CHECKED_IN) {
    throw new AppError('Visitor is not currently checked in', 400, 'INVALID_STATUS');
  }

  const now = new Date();
  const overstayFlagged = now.getTime() > pass.windowEnd.getTime();

  const updated = await prisma.$transaction(async (tx) => {
    const p = await tx.visitorPass.update({
      where: { id },
      data: {
        status: VisitorRequestStatus.CHECKED_OUT,
        exitTime: now,
        checkedOutById: actor.id,
        overstayFlagged,
      },
    });
    await tx.gateLog.create({
      data: {
        gateName: input.gateName,
        entityType: GateLogEntityType.VISITOR,
        direction: GateDirection.EXIT,
        subjectName: pass.visitorName,
        identifier: pass.shortCode,
        visitorPassId: pass.id,
        loggedById: actor.id,
        notes: overstayFlagged ? 'OVERSTAY FLAGGED' : (input.notes ?? null),
      },
    });
    return p;
  });

  return sanitizeVisitorPass(updated, actor);
}

export async function listVisitors(user: AuthUser, query: ListVisitorsQuery) {
  const isGateOrAdmin =
    user.role === Role.SECURITY || user.role === Role.ADMIN || user.role === Role.WARDEN;
  const where: Prisma.VisitorPassWhereInput = {
    ...(isGateOrAdmin ? {} : { hostId: user.id }),
    ...(user.role === Role.WARDEN && !query.status
      ? { OR: [{ isHostelVisit: true }, { hostId: user.id }] }
      : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.fromDate || query.toDate
      ? {
          visitDate: {
            ...(query.fromDate ? { gte: new Date(query.fromDate) } : {}),
            ...(query.toDate ? { lte: new Date(query.toDate) } : {}),
          },
        }
      : {}),
    ...(query.search
      ? {
          OR: [
            { visitorName: { contains: query.search, mode: 'insensitive' } },
            { shortCode: { contains: query.search, mode: 'insensitive' } },
            { purpose: { contains: query.search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const rows = await prisma.visitorPass.findMany({
    where,
    include: {
      host: { select: { id: true, name: true, email: true, role: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 200,
  });

  return rows.map((row) => sanitizeVisitorPass(row, user));
}

function csvEscape(value: string | number): string {
  const raw = String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function exportVisitorsCsv(user: AuthUser, query: ListVisitorsQuery): Promise<string> {
  const rows = await listVisitors(user, query);
  const header = [
    'Code',
    'Visitor Name',
    'Purpose',
    'Host',
    'Status',
    'People',
    'Window Start',
    'Window End',
    'Entry Time',
    'Exit Time',
    'Overstay Flagged',
  ].join(',');
  const lines = rows.map((r) =>
    [
      csvEscape(r.shortCode),
      csvEscape(r.visitorName),
      csvEscape(r.purpose),
      csvEscape(r.host.name),
      r.status,
      r.peopleCount,
      r.windowStart.toISOString(),
      r.windowEnd.toISOString(),
      r.entryTime ? r.entryTime.toISOString() : '',
      r.exitTime ? r.exitTime.toISOString() : '',
      r.overstayFlagged ? 'YES' : 'NO',
    ].join(','),
  );
  return [header, ...lines].join('\n');
}

export async function listBlacklist() {
  return prisma.visitorBlacklist.findMany({
    where: { isActive: true },
    include: { addedBy: { select: { id: true, name: true } } },
    orderBy: { createdAt: 'desc' },
  });
}

export async function addToBlacklist(actor: AuthUser, input: CreateBlacklistInput) {
  const phone = normalizePhone(input.phone);
  return prisma.visitorBlacklist.upsert({
    where: { phone },
    update: {
      visitorName: input.visitorName,
      reason: input.reason,
      addedById: actor.id,
      isActive: true,
    },
    create: {
      visitorName: input.visitorName,
      phone,
      reason: input.reason,
      addedById: actor.id,
    },
  });
}

export async function removeFromBlacklist(id: string) {
  return prisma.visitorBlacklist.update({
    where: { id },
    data: { isActive: false },
  });
}

export async function runVisitorRetentionCleanup(
  retentionDays: number = getVisitorRetentionDays(),
  now: Date = new Date(),
): Promise<{ anonymizedCount: number }> {
  const cutoff = new Date(now.getTime() - retentionDays * 24 * 60 * 60 * 1000);
  const result = await prisma.visitorPass.updateMany({
    where: {
      anonymizedAt: null,
      windowEnd: { lt: cutoff },
      status: {
        in: [
          VisitorRequestStatus.CHECKED_OUT,
          VisitorRequestStatus.EXPIRED,
          VisitorRequestStatus.REJECTED,
          VisitorRequestStatus.CANCELLED,
        ],
      },
    },
    data: {
      visitorName: 'Anonymized Visitor',
      visitorPhone: 'REDACTED',
      vehicleNumber: null,
      anonymizedAt: now,
    },
  });
  return { anonymizedCount: result.count };
}

export function startVisitorRetentionCron(): void {
  registerScheduledJob({
    name: 'visitor-retention',
    intervalMs: 24 * 60 * 60 * 1000,
    intervalEnvVar: 'CRON_VISITOR_INTERVAL_MS',
    enabledEnvVar: 'CRON_VISITOR_ENABLED',
    run: () => runVisitorRetentionCleanup(),
  });
}
