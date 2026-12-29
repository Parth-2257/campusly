import crypto from 'node:crypto';
import QRCode from 'qrcode';
import {
  GateDirection,
  GateLogEntityType,
  Role,
  VehicleRegistrationStatus,
  VisitorRequestStatus,
  type Prisma,
} from '@prisma/client';
import { prisma } from '../../config/db.js';
import { emitEventBroadcast } from '../../config/socket.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import { persistUploadedFile, type UploadPolicy } from '../../utils/storage.util.js';
import { notify } from '../notifications/notifications.service.js';
import type {
  CreateGateLogInput,
  CreateParkingLotInput,
  ListGateLogsQuery,
  LogVehicleGateInput,
  RegisterVehicleInput,
  ReviewVehicleInput,
  TriggerCampusAlertInput,
} from './gate.validation.js';

export const VEHICLE_DOC_POLICY: UploadPolicy = {
  folder: 'vehicles',
  maxBytes: 5 * 1024 * 1024,
  allowedMimeTypes: ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'],
  allowedExtensions: ['.pdf', '.png', '.jpg', '.jpeg', '.webp'],
  label: 'Vehicle Registration Document',
};

export interface VehicleTokenPayload {
  vid: string;
  plate: string;
  stk: string;
  n: string;
}

function getGateQrSecret(override?: string): string {
  const secret =
    override?.trim() || process.env.GATE_QR_SECRET?.trim() || process.env.JWT_ACCESS_SECRET?.trim();
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new AppError(
      'GATE_QR_SECRET or JWT_ACCESS_SECRET must be configured in production',
      500,
      'SERVER_CONFIG_ERROR',
    );
  }
  return 'campusly_gate_dev_secret_change_in_prod';
}

export function normalizePlate(plate: string): string {
  return plate.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
}

export function signVehicleToken(payload: VehicleTokenPayload, secretOverride?: string): string {
  const secret = getGateQrSecret(secretOverride);
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyVehicleToken(
  token: string,
  secretOverride?: string,
): { ok: true; payload: VehicleTokenPayload } | { ok: false; reason: string } {
  const secret = getGateQrSecret(secretOverride);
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
  try {
    const payload = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8'),
    ) as VehicleTokenPayload;
    if (!payload.vid || !payload.plate || !payload.stk || !payload.n) {
      return { ok: false, reason: 'MALFORMED' };
    }
    return { ok: true, payload };
  } catch {
    return { ok: false, reason: 'MALFORMED' };
  }
}

function isSecurityOrAdmin(role: Role): boolean {
  return role === Role.SECURITY || role === Role.ADMIN;
}

export async function registerVehicle(
  user: AuthUser,
  input: RegisterVehicleInput,
  file?: Express.Multer.File,
) {
  const normalized = normalizePlate(input.numberPlate);
  const existing = await prisma.vehicleRegistration.findUnique({
    where: { numberPlate: normalized },
  });
  if (existing) {
    throw new AppError(
      'A vehicle with this number plate is already registered',
      409,
      'DUPLICATE_PLATE',
    );
  }

  let documentUrl: string | null = null;
  let documentName: string | null = null;
  if (file) {
    const stored = await persistUploadedFile(file, VEHICLE_DOC_POLICY);
    documentUrl = stored.url;
    documentName = stored.name;
  }

  return prisma.vehicleRegistration.create({
    data: {
      ownerId: user.id,
      vehicleType: input.vehicleType,
      numberPlate: normalized,
      makeModel: input.makeModel,
      color: input.color,
      documentUrl,
      documentName,
      status: VehicleRegistrationStatus.PENDING,
    },
    include: {
      owner: { select: { id: true, name: true, email: true, role: true } },
    },
  });
}

export async function listVehicles(user: AuthUser) {
  const where: Prisma.VehicleRegistrationWhereInput = isSecurityOrAdmin(user.role)
    ? {}
    : { ownerId: user.id };
  return prisma.vehicleRegistration.findMany({
    where,
    include: {
      owner: { select: { id: true, name: true, email: true, role: true, phone: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function getVehicleDocumentMeta(user: AuthUser, id: string) {
  const vehicle = await prisma.vehicleRegistration.findUnique({ where: { id } });
  if (!vehicle || !vehicle.documentUrl) {
    throw new AppError('Vehicle document not found', 404, 'NOT_FOUND');
  }
  if (vehicle.ownerId !== user.id && !isSecurityOrAdmin(user.role)) {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }
  return {
    url: vehicle.documentUrl,
    name: vehicle.documentName || `${vehicle.numberPlate}-rc`,
    mimeType: 'application/octet-stream',
    inline: true,
  };
}

export async function reviewVehicle(actor: AuthUser, id: string, input: ReviewVehicleInput) {
  if (!isSecurityOrAdmin(actor.role)) {
    throw new AppError('Only security or admin can review vehicle registrations', 403, 'FORBIDDEN');
  }
  const vehicle = await prisma.vehicleRegistration.findUnique({ where: { id } });
  if (!vehicle) throw new AppError('Vehicle registration not found', 404, 'NOT_FOUND');

  if (input.decision === 'REJECT') {
    const rejected = await prisma.vehicleRegistration.update({
      where: { id },
      data: {
        status: VehicleRegistrationStatus.REJECTED,
        rejectionReason: input.rejectionReason || 'Rejected by security/admin',
      },
    });
    void notify([vehicle.ownerId], {
      type: 'GATE',
      title: 'Vehicle registration rejected',
      body: `Registration for ${vehicle.numberPlate} was rejected.`,
      link: '/gate',
    }).catch(() => {});
    return rejected;
  }

  const stickerNumber = `STK-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const tokenNonce = crypto.randomBytes(12).toString('hex');

  const approved = await prisma.vehicleRegistration.update({
    where: { id },
    data: {
      status: VehicleRegistrationStatus.APPROVED,
      stickerNumber,
      tokenNonce,
      approvedById: actor.id,
      approvedAt: new Date(),
    },
  });

  void notify([vehicle.ownerId], {
    type: 'GATE',
    title: 'Vehicle registration approved',
    body: `Your vehicle ${vehicle.numberPlate} is approved. Parking sticker: ${stickerNumber}.`,
    link: '/gate',
  }).catch(() => {});

  return approved;
}

export async function getVehicleQr(user: AuthUser, id: string) {
  const vehicle = await prisma.vehicleRegistration.findUnique({
    where: { id },
    include: { owner: { select: { id: true, name: true, email: true } } },
  });
  if (!vehicle) throw new AppError('Vehicle not found', 404, 'NOT_FOUND');
  if (vehicle.ownerId !== user.id && !isSecurityOrAdmin(user.role)) {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }
  if (
    vehicle.status !== VehicleRegistrationStatus.APPROVED ||
    !vehicle.stickerNumber ||
    !vehicle.tokenNonce
  ) {
    throw new AppError('QR code is only available for approved vehicles', 400, 'NOT_APPROVED');
  }

  const token = signVehicleToken({
    vid: vehicle.id,
    plate: vehicle.numberPlate,
    stk: vehicle.stickerNumber,
    n: vehicle.tokenNonce,
  });
  const qrDataUrl = await QRCode.toDataURL(token, { width: 240, margin: 1 });
  return {
    id: vehicle.id,
    numberPlate: vehicle.numberPlate,
    stickerNumber: vehicle.stickerNumber,
    token,
    qrDataUrl,
    owner: vehicle.owner,
  };
}

export async function lookupVehicleByPlate(plate: string) {
  const normalized = normalizePlate(plate);
  const vehicle = await prisma.vehicleRegistration.findUnique({
    where: { numberPlate: normalized },
    include: {
      owner: { select: { id: true, name: true, email: true, role: true, phone: true } },
    },
  });
  if (!vehicle) {
    return { registered: false, numberPlate: normalized, vehicle: null };
  }
  return { registered: true, numberPlate: normalized, vehicle };
}

export async function logVehicleGateEvent(actor: AuthUser, input: LogVehicleGateInput) {
  if (!isSecurityOrAdmin(actor.role)) {
    throw new AppError('Only security or admin can log vehicle gate events', 403, 'FORBIDDEN');
  }

  let plate = input.numberPlate ? normalizePlate(input.numberPlate) : '';
  let matchedVehicle = null;

  if (input.token) {
    const verified = verifyVehicleToken(input.token);
    if (!verified.ok) {
      throw new AppError(`Invalid vehicle QR: ${verified.reason}`, 400, 'INVALID_QR');
    }
    matchedVehicle = await prisma.vehicleRegistration.findUnique({
      where: { id: verified.payload.vid },
      include: { owner: { select: { id: true, name: true } } },
    });
    if (!matchedVehicle || matchedVehicle.tokenNonce !== verified.payload.n) {
      throw new AppError('Vehicle QR revoked or not found', 404, 'INVALID_QR');
    }
    plate = matchedVehicle.numberPlate;
  } else if (plate) {
    matchedVehicle = await prisma.vehicleRegistration.findUnique({
      where: { numberPlate: plate },
      include: { owner: { select: { id: true, name: true } } },
    });
  } else {
    throw new AppError('Provide either numberPlate or QR token', 400, 'BAD_REQUEST');
  }

  const approvedVehicle =
    matchedVehicle && matchedVehicle.status === VehicleRegistrationStatus.APPROVED
      ? matchedVehicle
      : null;

  return prisma.gateLog.create({
    data: {
      gateName: input.gateName,
      entityType: GateLogEntityType.VEHICLE,
      direction: input.direction,
      subjectName: approvedVehicle
        ? `${approvedVehicle.owner.name} (${plate})`
        : `Visitor Vehicle (${plate})`,
      identifier: plate,
      userId: approvedVehicle ? approvedVehicle.ownerId : null,
      vehicleId: matchedVehicle?.id ?? null,
      parkingLotId: input.parkingLotId ?? null,
      isUnregisteredVehicle: !approvedVehicle,
      loggedById: actor.id,
      notes: input.notes ?? null,
    },
    include: {
      parkingLot: { select: { id: true, code: true, name: true } },
    },
  });
}

export async function listParkingLots() {
  const lots = await prisma.parkingLot.findMany({
    where: { isActive: true },
    orderBy: { code: 'asc' },
  });

  const grouped = await prisma.gateLog.groupBy({
    by: ['parkingLotId', 'direction'],
    where: { parkingLotId: { not: null } },
    _count: { _all: true },
  });

  const counts = new Map<string, { entries: number; exits: number }>();
  for (const row of grouped) {
    if (!row.parkingLotId) continue;
    const cur = counts.get(row.parkingLotId) ?? { entries: 0, exits: 0 };
    if (row.direction === GateDirection.ENTRY) cur.entries += row._count._all;
    else cur.exits += row._count._all;
    counts.set(row.parkingLotId, cur);
  }

  return lots.map((lot) => {
    const c = counts.get(lot.id) ?? { entries: 0, exits: 0 };
    const occupied = Math.max(0, Math.min(lot.capacity, c.entries - c.exits));
    return {
      ...lot,
      occupied,
      available: Math.max(0, lot.capacity - occupied),
    };
  });
}

export async function createParkingLot(input: CreateParkingLotInput) {
  return prisma.parkingLot.create({
    data: {
      code: input.code.toUpperCase(),
      name: input.name,
      capacity: input.capacity,
      locationDesc: input.locationDesc,
      latitude: input.latitude,
      longitude: input.longitude,
    },
  });
}

export async function createGateLog(actor: AuthUser, input: CreateGateLogInput) {
  if (!isSecurityOrAdmin(actor.role)) {
    throw new AppError('Only security or admin can log gate entries', 403, 'FORBIDDEN');
  }
  return prisma.gateLog.create({
    data: {
      gateName: input.gateName,
      entityType: input.entityType,
      direction: input.direction,
      subjectName: input.subjectName,
      identifier: input.identifier ?? null,
      userId: input.userId ?? null,
      outpassId: input.outpassId ?? null,
      loggedById: actor.id,
      notes: input.notes ?? null,
    },
  });
}

export async function listGateLogs(query: ListGateLogsQuery) {
  let dateFilter: Prisma.DateTimeFilter | undefined;
  if (query.date) {
    const start = new Date(`${query.date}T00:00:00.000Z`);
    const end = new Date(`${query.date}T23:59:59.999Z`);
    dateFilter = { gte: start, lte: end };
  }

  const where: Prisma.GateLogWhereInput = {
    ...(query.entityType ? { entityType: query.entityType } : {}),
    ...(query.direction ? { direction: query.direction } : {}),
    ...(query.gateName ? { gateName: { contains: query.gateName, mode: 'insensitive' } } : {}),
    ...(dateFilter ? { loggedAt: dateFilter } : {}),
    ...(query.search
      ? {
          OR: [
            { subjectName: { contains: query.search, mode: 'insensitive' } },
            { identifier: { contains: query.search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  return prisma.gateLog.findMany({
    where,
    include: {
      loggedBy: { select: { id: true, name: true } },
      parkingLot: { select: { id: true, code: true, name: true } },
    },
    orderBy: { loggedAt: 'desc' },
    take: 250,
  });
}

export async function getCurrentlyInsideCampus() {
  const [checkedInVisitors, recentVehicleLogs] = await Promise.all([
    prisma.visitorPass.findMany({
      where: { status: VisitorRequestStatus.CHECKED_IN },
      include: { host: { select: { id: true, name: true, role: true } } },
      orderBy: { entryTime: 'desc' },
    }),
    prisma.gateLog.findMany({
      where: { entityType: GateLogEntityType.VEHICLE },
      orderBy: { loggedAt: 'desc' },
      take: 300,
    }),
  ]);

  const latestByPlate = new Map<string, (typeof recentVehicleLogs)[number]>();
  for (const log of recentVehicleLogs) {
    const key = log.identifier || log.id;
    if (!latestByPlate.has(key)) {
      latestByPlate.set(key, log);
    }
  }
  const vehiclesInside = [...latestByPlate.values()].filter(
    (l) => l.direction === GateDirection.ENTRY,
  );

  return {
    visitorsInsideCount: checkedInVisitors.length,
    vehiclesInsideCount: vehiclesInside.length,
    visitorsInside: checkedInVisitors,
    vehiclesInside,
  };
}

export async function getDailyGateSummary() {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const [todayLogs, inside, parkingLots] = await Promise.all([
    prisma.gateLog.findMany({
      where: { loggedAt: { gte: startOfDay } },
      select: { entityType: true, direction: true, isUnregisteredVehicle: true },
    }),
    getCurrentlyInsideCampus(),
    listParkingLots(),
  ]);

  return {
    totalToday: todayLogs.length,
    entriesToday: todayLogs.filter((l) => l.direction === GateDirection.ENTRY).length,
    exitsToday: todayLogs.filter((l) => l.direction === GateDirection.EXIT).length,
    unregisteredVehiclesToday: todayLogs.filter((l) => l.isUnregisteredVehicle).length,
    byEntityType: {
      PERSON: todayLogs.filter((l) => l.entityType === GateLogEntityType.PERSON).length,
      VEHICLE: todayLogs.filter((l) => l.entityType === GateLogEntityType.VEHICLE).length,
      VISITOR: todayLogs.filter((l) => l.entityType === GateLogEntityType.VISITOR).length,
      OUTPASS: todayLogs.filter((l) => l.entityType === GateLogEntityType.OUTPASS).length,
    },
    visitorsInsideCount: inside.visitorsInsideCount,
    vehiclesInsideCount: inside.vehiclesInsideCount,
    parkingLots,
  };
}

export async function getActiveAlerts() {
  return prisma.campusAlert.findMany({
    where: { isActive: true },
    include: { triggeredBy: { select: { id: true, name: true, role: true } } },
    orderBy: { createdAt: 'desc' },
  });
}

export async function triggerCampusAlert(actor: AuthUser, input: TriggerCampusAlertInput) {
  if (actor.role !== Role.ADMIN) {
    throw new AppError('Only admins can trigger campus emergency alerts', 403, 'FORBIDDEN');
  }

  const alert = await prisma.$transaction(async (tx) => {
    const created = await tx.campusAlert.create({
      data: {
        severity: input.severity,
        title: input.title,
        message: input.message,
        reason: input.reason,
        triggeredById: actor.id,
      },
      include: { triggeredBy: { select: { id: true, name: true, role: true } } },
    });

    await tx.adminAuditLog.create({
      data: {
        actorId: actor.id,
        action: 'CAMPUS_ALERT_TRIGGERED',
        entityType: 'CampusAlert',
        entityId: created.id,
        summary: `Triggered ${input.severity} alert: ${input.title} (Reason: ${input.reason})`,
        metadata: { severity: input.severity, reason: input.reason },
      },
    });

    return created;
  });

  emitEventBroadcast('campus:alert', alert);

  const activeUsers = await prisma.user.findMany({
    where: { isActive: true },
    select: { id: true },
  });
  if (activeUsers.length > 0) {
    void notify(
      activeUsers.map((u) => u.id),
      {
        type: 'SYSTEM',
        title: `EMERGENCY [${input.severity}]: ${input.title}`,
        body: input.message,
        link: '/gate',
        metadata: { alertId: alert.id, severity: input.severity },
      },
    ).catch(() => {});
  }

  return alert;
}

export async function resolveCampusAlert(actor: AuthUser, id: string) {
  if (actor.role !== Role.ADMIN) {
    throw new AppError('Only admins can resolve campus alerts', 403, 'FORBIDDEN');
  }

  const existing = await prisma.campusAlert.findUnique({ where: { id } });
  if (!existing) throw new AppError('Campus alert not found', 404, 'NOT_FOUND');

  const resolved = await prisma.$transaction(async (tx) => {
    const updated = await tx.campusAlert.update({
      where: { id },
      data: {
        isActive: false,
        resolvedById: actor.id,
        resolvedAt: new Date(),
      },
    });

    await tx.adminAuditLog.create({
      data: {
        actorId: actor.id,
        action: 'CAMPUS_ALERT_RESOLVED',
        entityType: 'CampusAlert',
        entityId: id,
        summary: `Resolved ${existing.severity} alert: ${existing.title}`,
      },
    });

    return updated;
  });

  emitEventBroadcast('campus:alert:resolved', { id: resolved.id });
  return resolved;
}
