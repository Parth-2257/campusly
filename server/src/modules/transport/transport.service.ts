import crypto from 'node:crypto';
import QRCode from 'qrcode';
import {
  BusCondition,
  BusPassPeriod,
  BusPassStatus,
  BusTripStatus,
  Role,
  type Prisma,
} from '@prisma/client';
import { prisma } from '../../config/db.js';
import { getIO } from '../../config/socket.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import { notify } from '../notifications/notifications.service.js';
import type {
  AnnouncementInput,
  ApplyPassInput,
  CreateBusInput,
  CreateIncidentInput,
  CreateRouteInput,
  CreateScheduleInput,
  ReviewIncidentInput,
  ReviewPassInput,
  StartTripInput,
  SubscribeRouteInput,
  UpdateBusInput,
  UpdateLocationInput,
  UpdateRouteInput,
} from './transport.validation.js';

export interface BusPassTokenPayload {
  pid: string;
  uid: string;
  rid: string;
  n: string;
  exp: number;
}

const DEFAULT_AVG_SPEED_KMH = 25;
const APPROACHING_RADIUS_METERS = 500;
const approachingSentCache = new Set<string>();
const lastLocationUpdateMs = new Map<string, number>();

function getTransportQrSecret(override?: string): string {
  const secret =
    override?.trim() ||
    process.env.TRANSPORT_QR_SECRET?.trim() ||
    process.env.JWT_ACCESS_SECRET?.trim();
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new AppError(
      'TRANSPORT_QR_SECRET or JWT_ACCESS_SECRET must be configured in production',
      500,
      'SERVER_CONFIG_ERROR',
    );
  }
  return 'campusly_transport_dev_secret_change_in_prod';
}

export function getLocationIntervalMs(): number {
  const raw = Number(process.env.TRANSPORT_LOCATION_INTERVAL_MS ?? 3000);
  return Number.isFinite(raw) && raw >= 500 ? Math.floor(raw) : 3000;
}

export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function estimateEtaMinutes(distanceMeters: number, speedKmh?: number | null): number {
  const effectiveSpeed = speedKmh && speedKmh >= 5 ? speedKmh : DEFAULT_AVG_SPEED_KMH;
  const hours = distanceMeters / 1000 / effectiveSpeed;
  return Math.max(1, Math.round(hours * 60));
}

export function computePassValidityDates(
  period: BusPassPeriod,
  fromDate: Date = new Date(),
): { validFrom: Date; validUntil: Date } {
  const validFrom = new Date(fromDate);
  const validUntil = new Date(fromDate);
  if (period === BusPassPeriod.MONTHLY) {
    validUntil.setMonth(validUntil.getMonth() + 1);
  } else if (period === BusPassPeriod.SEMESTER) {
    validUntil.setMonth(validUntil.getMonth() + 6);
  } else {
    validUntil.setFullYear(validUntil.getFullYear() + 1);
  }
  return { validFrom, validUntil };
}

export function signBusPassToken(payload: BusPassTokenPayload, secretOverride?: string): string {
  const secret = getTransportQrSecret(secretOverride);
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyBusPassToken(
  token: string,
  secretOverride?: string,
  nowMs: number = Date.now(),
):
  | { ok: true; payload: BusPassTokenPayload }
  | { ok: false; reason: 'MALFORMED' | 'INVALID_SIGNATURE' | 'EXPIRED' } {
  const secret = getTransportQrSecret(secretOverride);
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
  let payload: BusPassTokenPayload;
  try {
    payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as BusPassTokenPayload;
  } catch {
    return { ok: false, reason: 'MALFORMED' };
  }
  if (
    !payload.pid ||
    !payload.uid ||
    !payload.rid ||
    !payload.n ||
    typeof payload.exp !== 'number'
  ) {
    return { ok: false, reason: 'MALFORMED' };
  }
  if (payload.exp * 1000 < nowMs) {
    return { ok: false, reason: 'EXPIRED' };
  }
  return { ok: true, payload };
}

function isManagerRole(role: Role): boolean {
  return role === Role.ADMIN || role === Role.TRANSPORT_MANAGER;
}

function isDriverOrManagerRole(role: Role): boolean {
  return role === Role.BUS_DRIVER || isManagerRole(role);
}

export async function canUserTrackRoute(
  userId: string,
  role: Role,
  routeId: string,
): Promise<boolean> {
  if (isManagerRole(role)) return true;
  if (role === Role.BUS_DRIVER) {
    const assigned = await prisma.busSchedule.findFirst({
      where: { routeId, isActive: true, bus: { driverId: userId } },
      select: { id: true },
    });
    if (assigned) return true;
    const activeTrip = await prisma.busTrip.findFirst({
      where: { routeId, driverId: userId, status: BusTripStatus.IN_PROGRESS },
      select: { id: true },
    });
    if (activeTrip) return true;
  }
  const [sub, pass] = await Promise.all([
    prisma.busRouteSubscription.findUnique({
      where: { routeId_userId: { routeId, userId } },
      select: { id: true },
    }),
    prisma.busPass.findFirst({
      where: {
        routeId,
        userId,
        status: BusPassStatus.APPROVED,
        validUntil: { gte: new Date() },
      },
      select: { id: true },
    }),
  ]);
  return Boolean(sub || pass);
}

export async function getRouteCapacity(routeId: string): Promise<number> {
  const schedules = await prisma.busSchedule.findMany({
    where: {
      routeId,
      isActive: true,
      isHoliday: false,
      busId: { not: null },
      bus: { isActive: true, condition: { not: BusCondition.OUT_OF_SERVICE } },
    },
    select: {
      bus: { select: { id: true, capacity: true } },
    },
  });
  const seen = new Set<string>();
  let total = 0;
  for (const s of schedules) {
    if (s.bus && !seen.has(s.bus.id)) {
      seen.add(s.bus.id);
      total += s.bus.capacity;
    }
  }
  return total;
}

export async function listRoutes(user: AuthUser, stopQuery?: string) {
  const where: Prisma.BusRouteWhereInput = {
    ...(isManagerRole(user.role) ? {} : { isActive: true }),
    ...(stopQuery?.trim()
      ? {
          OR: [
            { name: { contains: stopQuery.trim(), mode: 'insensitive' } },
            { code: { contains: stopQuery.trim(), mode: 'insensitive' } },
            {
              stops: {
                some: {
                  OR: [
                    { name: { contains: stopQuery.trim(), mode: 'insensitive' } },
                    { landmark: { contains: stopQuery.trim(), mode: 'insensitive' } },
                  ],
                },
              },
            },
          ],
        }
      : {}),
  };

  const routes = await prisma.busRoute.findMany({
    where,
    include: {
      stops: { orderBy: { sequence: 'asc' } },
      schedules: {
        where: { isActive: true },
        include: { bus: { select: { id: true, label: true, numberPlate: true, capacity: true } } },
        orderBy: [{ dayOfWeek: 'asc' }, { departureTime: 'asc' }],
      },
      subscriptions: {
        where: { userId: user.id },
        select: { id: true, stopId: true },
      },
      _count: {
        select: {
          subscriptions: true,
          passes: { where: { status: BusPassStatus.APPROVED } },
        },
      },
    },
    orderBy: { code: 'asc' },
  });

  const activeTrips = await prisma.busTrip.findMany({
    where: { status: BusTripStatus.IN_PROGRESS },
    include: {
      bus: { select: { id: true, label: true, numberPlate: true, capacity: true } },
      nextStop: { select: { id: true, name: true, sequence: true } },
    },
  });
  const tripByRoute = new Map(activeTrips.map((t) => [t.routeId, t]));

  return Promise.all(
    routes.map(async (route) => {
      const capacity = await getRouteCapacity(route.id);
      const isSubscribed = route.subscriptions.length > 0;
      const activeTrip = tripByRoute.get(route.id);
      return {
        ...route,
        capacity,
        approvedPassCount: route._count.passes,
        subscriberCount: route._count.subscriptions,
        isSubscribed,
        subscribedStopId: route.subscriptions[0]?.stopId ?? null,
        activeTrip:
          activeTrip && (isSubscribed || isManagerRole(user.role) || user.role === Role.BUS_DRIVER)
            ? activeTrip
            : activeTrip
              ? {
                  id: activeTrip.id,
                  status: activeTrip.status,
                  startedAt: activeTrip.startedAt,
                  delayMinutes: activeTrip.delayMinutes,
                }
              : null,
      };
    }),
  );
}

export async function createRoute(input: CreateRouteInput) {
  const sortedStops = [...input.stops].sort((a, b) => a.sequence - b.sequence);
  return prisma.busRoute.create({
    data: {
      code: input.code.toUpperCase(),
      name: input.name,
      description: input.description,
      stops: {
        create: sortedStops.map((stop, idx) => ({
          name: stop.name,
          sequence: idx + 1,
          latitude: stop.latitude,
          longitude: stop.longitude,
          scheduledOffsetMin: stop.scheduledOffsetMin,
          landmark: stop.landmark,
        })),
      },
    },
    include: { stops: { orderBy: { sequence: 'asc' } } },
  });
}

export async function updateRoute(id: string, input: UpdateRouteInput) {
  const existing = await prisma.busRoute.findUnique({ where: { id } });
  if (!existing) throw new AppError('Route not found', 404, 'NOT_FOUND');

  return prisma.$transaction(async (tx) => {
    if (input.stops) {
      await tx.busStop.deleteMany({ where: { routeId: id } });
      const sorted = [...input.stops].sort((a, b) => a.sequence - b.sequence);
      await tx.busStop.createMany({
        data: sorted.map((s, idx) => ({
          routeId: id,
          name: s.name,
          sequence: idx + 1,
          latitude: s.latitude,
          longitude: s.longitude,
          scheduledOffsetMin: s.scheduledOffsetMin,
          landmark: s.landmark,
        })),
      });
    }
    return tx.busRoute.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
      include: { stops: { orderBy: { sequence: 'asc' } } },
    });
  });
}

export async function listBuses() {
  return prisma.bus.findMany({
    include: {
      driver: { select: { id: true, name: true, email: true, phone: true } },
    },
    orderBy: { label: 'asc' },
  });
}

export async function listDrivers() {
  return prisma.user.findMany({
    where: { role: Role.BUS_DRIVER, isActive: true },
    select: { id: true, name: true, email: true, phone: true },
    orderBy: { name: 'asc' },
  });
}

export async function createBus(input: CreateBusInput) {
  return prisma.bus.create({
    data: {
      numberPlate: input.numberPlate.toUpperCase(),
      label: input.label,
      capacity: input.capacity,
      driverId: input.driverId ?? null,
      condition: input.condition,
      notes: input.notes,
    },
    include: {
      driver: { select: { id: true, name: true, email: true, phone: true } },
    },
  });
}

export async function updateBus(id: string, input: UpdateBusInput) {
  const existing = await prisma.bus.findUnique({ where: { id } });
  if (!existing) throw new AppError('Bus not found', 404, 'NOT_FOUND');

  const updated = await prisma.bus.update({
    where: { id },
    data: {
      ...(input.label !== undefined ? { label: input.label } : {}),
      ...(input.capacity !== undefined ? { capacity: input.capacity } : {}),
      ...(input.driverId !== undefined ? { driverId: input.driverId } : {}),
      ...(input.condition !== undefined ? { condition: input.condition } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
    include: {
      driver: { select: { id: true, name: true, email: true, phone: true } },
    },
  });

  // If capacity increased, check if any routes using this bus can promote waitlisted passes
  if (input.capacity !== undefined && input.capacity > existing.capacity) {
    const schedules = await prisma.busSchedule.findMany({
      where: { busId: id, isActive: true },
      select: { routeId: true },
    });
    const routeIds = [...new Set(schedules.map((s) => s.routeId))];
    for (const rid of routeIds) {
      await promoteWaitlistForRoute(rid);
    }
  }

  return updated;
}

export async function createSchedule(input: CreateScheduleInput) {
  return prisma.busSchedule.create({
    data: {
      routeId: input.routeId,
      busId: input.busId ?? null,
      dayOfWeek: input.dayOfWeek,
      shift: input.shift,
      departureTime: input.departureTime,
      isHoliday: input.isHoliday,
      holidayDate: input.holidayDate ? new Date(input.holidayDate) : null,
    },
    include: {
      route: { select: { id: true, code: true, name: true } },
      bus: { select: { id: true, label: true, numberPlate: true, capacity: true } },
    },
  });
}

export async function deleteSchedule(id: string) {
  return prisma.busSchedule.delete({ where: { id } });
}

export async function subscribeRoute(user: AuthUser, routeId: string, input: SubscribeRouteInput) {
  const route = await prisma.busRoute.findUnique({ where: { id: routeId } });
  if (!route || !route.isActive) {
    throw new AppError('Route not found or inactive', 404, 'NOT_FOUND');
  }
  return prisma.busRouteSubscription.upsert({
    where: { routeId_userId: { routeId, userId: user.id } },
    update: { stopId: input.stopId ?? null },
    create: { routeId, userId: user.id, stopId: input.stopId ?? null },
  });
}

export async function unsubscribeRoute(user: AuthUser, routeId: string) {
  await prisma.busRouteSubscription.deleteMany({
    where: { routeId, userId: user.id },
  });
  return { unsubscribed: true };
}

export async function applyForPass(user: AuthUser, input: ApplyPassInput) {
  const [route, stop] = await Promise.all([
    prisma.busRoute.findUnique({ where: { id: input.routeId } }),
    prisma.busStop.findFirst({ where: { id: input.stopId, routeId: input.routeId } }),
  ]);
  if (!route || !route.isActive) {
    throw new AppError('Route not found or inactive', 404, 'NOT_FOUND');
  }
  if (!stop) {
    throw new AppError('Stop does not belong to the selected route', 400, 'BAD_REQUEST');
  }

  const existingActive = await prisma.busPass.findFirst({
    where: {
      userId: user.id,
      routeId: input.routeId,
      status: { in: [BusPassStatus.PENDING, BusPassStatus.APPROVED, BusPassStatus.WAITLISTED] },
    },
  });
  if (existingActive) {
    throw new AppError(
      'You already have an active, pending, or waitlisted pass for this route',
      409,
      'DUPLICATE_PASS',
    );
  }

  return prisma.busPass.create({
    data: {
      userId: user.id,
      routeId: input.routeId,
      stopId: input.stopId,
      period: input.period,
      feeReference: input.feeReference,
      status: BusPassStatus.PENDING,
    },
    include: {
      route: { select: { id: true, code: true, name: true } },
      stop: { select: { id: true, name: true, sequence: true } },
    },
  });
}

export async function listPasses(user: AuthUser) {
  const where: Prisma.BusPassWhereInput = isManagerRole(user.role) ? {} : { userId: user.id };
  return prisma.busPass.findMany({
    where,
    include: {
      user: { select: { id: true, name: true, email: true, role: true, rollNumber: true } },
      route: { select: { id: true, code: true, name: true } },
      stop: { select: { id: true, name: true, sequence: true } },
    },
    orderBy: [{ createdAt: 'desc' }],
  });
}

export async function reviewPass(actor: AuthUser, passId: string, input: ReviewPassInput) {
  const pass = await prisma.busPass.findUnique({
    where: { id: passId },
    include: { route: true },
  });
  if (!pass) throw new AppError('Bus pass not found', 404, 'NOT_FOUND');

  if (input.decision === 'REJECT') {
    const wasApproved = pass.status === BusPassStatus.APPROVED;
    const updated = await prisma.busPass.update({
      where: { id: passId },
      data: {
        status: BusPassStatus.REJECTED,
        rejectionReason: input.rejectionReason || 'Rejected by transport manager',
        waitlistPosition: null,
      },
    });
    if (wasApproved) {
      await promoteWaitlistForRoute(pass.routeId);
    }
    void notify([pass.userId], {
      type: 'TRANSPORT',
      title: 'Bus pass request rejected',
      body: `Your bus pass for ${pass.route.name} was rejected.`,
      link: '/transport',
    }).catch(() => {});
    return updated;
  }

  // APPROVE: check capacity
  const capacity = await getRouteCapacity(pass.routeId);
  const approvedCount = await prisma.busPass.count({
    where: {
      routeId: pass.routeId,
      status: BusPassStatus.APPROVED,
      validUntil: { gte: new Date() },
    },
  });

  if (capacity > 0 && approvedCount >= capacity) {
    const maxWait = await prisma.busPass.aggregate({
      where: { routeId: pass.routeId, status: BusPassStatus.WAITLISTED },
      _max: { waitlistPosition: true },
    });
    const nextPos = (maxWait._max.waitlistPosition ?? 0) + 1;
    const waitlisted = await prisma.busPass.update({
      where: { id: passId },
      data: {
        status: BusPassStatus.WAITLISTED,
        waitlistPosition: nextPos,
        approvedById: actor.id,
      },
    });
    void notify([pass.userId], {
      type: 'TRANSPORT',
      title: 'Bus pass added to waitlist',
      body: `${pass.route.name} is at full capacity (${capacity} seats). You are #${nextPos} on the waitlist.`,
      link: '/transport',
    }).catch(() => {});
    return waitlisted;
  }

  const { validFrom, validUntil } = computePassValidityDates(pass.period);
  const tokenNonce = crypto.randomBytes(12).toString('hex');
  const approved = await prisma.busPass.update({
    where: { id: passId },
    data: {
      status: BusPassStatus.APPROVED,
      waitlistPosition: null,
      validFrom,
      validUntil,
      tokenNonce,
      approvedById: actor.id,
      approvedAt: new Date(),
    },
  });

  // Auto-subscribe user to the route so they get live tracking & alerts
  await prisma.busRouteSubscription.upsert({
    where: { routeId_userId: { routeId: pass.routeId, userId: pass.userId } },
    update: { stopId: pass.stopId },
    create: { routeId: pass.routeId, userId: pass.userId, stopId: pass.stopId },
  });

  void notify([pass.userId], {
    type: 'TRANSPORT',
    title: 'Bus pass approved',
    body: `Your ${pass.period.toLowerCase()} pass for ${pass.route.name} is active. View your QR pass in Transport.`,
    link: '/transport',
  }).catch(() => {});

  return approved;
}

export async function cancelPass(user: AuthUser, passId: string) {
  const pass = await prisma.busPass.findUnique({ where: { id: passId } });
  if (!pass) throw new AppError('Bus pass not found', 404, 'NOT_FOUND');
  if (pass.userId !== user.id && !isManagerRole(user.role)) {
    throw new AppError('Not allowed to cancel this pass', 403, 'FORBIDDEN');
  }
  const wasApproved = pass.status === BusPassStatus.APPROVED;
  const cancelled = await prisma.busPass.update({
    where: { id: passId },
    data: { status: BusPassStatus.CANCELLED, waitlistPosition: null },
  });
  if (wasApproved) {
    await promoteWaitlistForRoute(pass.routeId);
  }
  return cancelled;
}

export async function promoteWaitlistForRoute(routeId: string) {
  const capacity = await getRouteCapacity(routeId);
  if (capacity <= 0) return null;

  const approvedCount = await prisma.busPass.count({
    where: {
      routeId,
      status: BusPassStatus.APPROVED,
      validUntil: { gte: new Date() },
    },
  });
  if (approvedCount >= capacity) return null;

  const nextInLine = await prisma.busPass.findFirst({
    where: { routeId, status: BusPassStatus.WAITLISTED },
    orderBy: [{ waitlistPosition: 'asc' }, { createdAt: 'asc' }],
    include: { route: { select: { name: true } } },
  });
  if (!nextInLine) return null;

  const { validFrom, validUntil } = computePassValidityDates(nextInLine.period);
  const tokenNonce = crypto.randomBytes(12).toString('hex');

  const promoted = await prisma.busPass.update({
    where: { id: nextInLine.id },
    data: {
      status: BusPassStatus.APPROVED,
      waitlistPosition: null,
      validFrom,
      validUntil,
      tokenNonce,
      approvedAt: new Date(),
    },
  });

  // Renumber remaining waitlist
  const remaining = await prisma.busPass.findMany({
    where: { routeId, status: BusPassStatus.WAITLISTED },
    orderBy: [{ waitlistPosition: 'asc' }, { createdAt: 'asc' }],
    select: { id: true },
  });
  for (let i = 0; i < remaining.length; i += 1) {
    await prisma.busPass.update({
      where: { id: remaining[i].id },
      data: { waitlistPosition: i + 1 },
    });
  }

  void notify([nextInLine.userId], {
    type: 'TRANSPORT',
    title: 'Bus pass promoted from waitlist!',
    body: `A seat opened up on ${nextInLine.route.name}. Your bus pass is now approved.`,
    link: '/transport',
  }).catch(() => {});

  return promoted;
}

export async function getPassQr(user: AuthUser, passId: string) {
  const pass = await prisma.busPass.findUnique({
    where: { id: passId },
    include: {
      route: { select: { id: true, code: true, name: true } },
      stop: { select: { id: true, name: true } },
      user: { select: { id: true, name: true, rollNumber: true } },
    },
  });
  if (!pass) throw new AppError('Bus pass not found', 404, 'NOT_FOUND');
  if (pass.userId !== user.id && !isManagerRole(user.role)) {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }
  if (pass.status !== BusPassStatus.APPROVED || !pass.tokenNonce || !pass.validUntil) {
    throw new AppError('QR code is only available for approved passes', 400, 'PASS_NOT_APPROVED');
  }
  if (pass.validUntil.getTime() < Date.now()) {
    throw new AppError('Bus pass has expired', 400, 'PASS_EXPIRED');
  }

  const token = signBusPassToken({
    pid: pass.id,
    uid: pass.userId,
    rid: pass.routeId,
    n: pass.tokenNonce,
    exp: Math.floor(pass.validUntil.getTime() / 1000),
  });
  const qrDataUrl = await QRCode.toDataURL(token, { width: 260, margin: 1 });
  return {
    passId: pass.id,
    token,
    qrDataUrl,
    validUntil: pass.validUntil,
    route: pass.route,
    stop: pass.stop,
    holder: pass.user,
  };
}

export async function startTrip(actor: AuthUser, input: StartTripInput) {
  if (!isDriverOrManagerRole(actor.role)) {
    throw new AppError('Only drivers or transport managers can start trips', 403, 'FORBIDDEN');
  }

  const [route, bus] = await Promise.all([
    prisma.busRoute.findUnique({
      where: { id: input.routeId },
      include: { stops: { orderBy: { sequence: 'asc' } } },
    }),
    prisma.bus.findUnique({ where: { id: input.busId } }),
  ]);
  if (!route) throw new AppError('Route not found', 404, 'NOT_FOUND');
  if (!bus || !bus.isActive || bus.condition === BusCondition.OUT_OF_SERVICE) {
    throw new AppError('Bus is not available for service', 400, 'BUS_UNAVAILABLE');
  }

  const existingTrip = await prisma.busTrip.findFirst({
    where: { busId: input.busId, status: BusTripStatus.IN_PROGRESS },
  });
  if (existingTrip) {
    throw new AppError('This bus already has an active trip in progress', 409, 'TRIP_ACTIVE');
  }

  const trip = await prisma.busTrip.create({
    data: {
      routeId: input.routeId,
      busId: input.busId,
      driverId: actor.id,
      scheduleId: input.scheduleId ?? null,
      status: BusTripStatus.IN_PROGRESS,
      nextStopId: route.stops[0]?.id ?? null,
      delayMinutes: input.delayMinutes,
      notes: input.notes,
    },
    include: {
      route: { include: { stops: { orderBy: { sequence: 'asc' } } } },
      bus: { select: { id: true, label: true, numberPlate: true, capacity: true } },
      nextStop: true,
    },
  });

  getIO()?.to(`transport:route:${route.id}`).emit('transport:trip:started', {
    tripId: trip.id,
    routeId: route.id,
    bus: trip.bus,
    startedAt: trip.startedAt,
  });

  return trip;
}

export async function updateTripLocation(
  actor: AuthUser,
  tripId: string,
  input: UpdateLocationInput,
) {
  const trip = await prisma.busTrip.findUnique({
    where: { id: tripId },
    include: {
      route: { include: { stops: { orderBy: { sequence: 'asc' } } } },
      bus: { select: { id: true, label: true, numberPlate: true } },
    },
  });
  if (!trip) throw new AppError('Trip not found', 404, 'NOT_FOUND');
  if (trip.status !== BusTripStatus.IN_PROGRESS) {
    throw new AppError('Trip is not in progress', 400, 'TRIP_NOT_ACTIVE');
  }
  if (trip.driverId !== actor.id && !isManagerRole(actor.role)) {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }

  const now = Date.now();
  const prevMs = lastLocationUpdateMs.get(tripId) ?? 0;
  const intervalMs = getLocationIntervalMs();
  if (now - prevMs < intervalMs) {
    return { throttled: true, tripId };
  }
  lastLocationUpdateMs.set(tripId, now);

  // Determine nearest stop & ETA
  let nearestStop = trip.route.stops[0] ?? null;
  let minDist = Infinity;
  for (const stop of trip.route.stops) {
    const d = haversineDistanceMeters(
      input.latitude,
      input.longitude,
      stop.latitude,
      stop.longitude,
    );
    if (d < minDist) {
      minDist = d;
      nearestStop = stop;
    }
  }
  const etaMinutes =
    nearestStop && Number.isFinite(minDist) ? estimateEtaMinutes(minDist, input.speedKmh) : null;

  const updated = await prisma.busTrip.update({
    where: { id: tripId },
    data: {
      lastLatitude: input.latitude,
      lastLongitude: input.longitude,
      lastSpeedKmh: input.speedKmh ?? null,
      lastLocationAt: new Date(now),
      nextStopId: nearestStop?.id ?? null,
      etaMinutes,
    },
  });

  getIO()
    ?.to(`transport:route:${trip.routeId}`)
    .emit('transport:location', {
      tripId: trip.id,
      routeId: trip.routeId,
      bus: trip.bus,
      latitude: input.latitude,
      longitude: input.longitude,
      speedKmh: input.speedKmh ?? null,
      nextStop: nearestStop
        ? { id: nearestStop.id, name: nearestStop.name, sequence: nearestStop.sequence }
        : null,
      etaMinutes,
      updatedAt: updated.lastLocationAt,
    });

  // Notify subscribers if bus is approaching their stop (< 500m)
  if (nearestStop && minDist <= APPROACHING_RADIUS_METERS) {
    const cacheKey = `${trip.id}:${nearestStop.id}`;
    if (!approachingSentCache.has(cacheKey)) {
      approachingSentCache.add(cacheKey);
      const subs = await prisma.busRouteSubscription.findMany({
        where: {
          routeId: trip.routeId,
          OR: [{ stopId: nearestStop.id }, { stopId: null }],
        },
        select: { userId: true },
      });
      const recipientIds = subs.map((s) => s.userId);
      if (recipientIds.length > 0) {
        void notify(recipientIds, {
          type: 'TRANSPORT',
          title: `Bus ${trip.bus.label} approaching ${nearestStop.name}`,
          body: `${trip.route.name} is within ${Math.round(minDist)}m of ${nearestStop.name} (ETA ~${etaMinutes ?? 1} min).`,
          link: '/transport',
        }).catch(() => {});
      }
    }
  }

  return {
    throttled: false,
    tripId: updated.id,
    nextStop: nearestStop,
    etaMinutes,
    lastLocationAt: updated.lastLocationAt,
  };
}

export async function endTrip(actor: AuthUser, tripId: string) {
  const trip = await prisma.busTrip.findUnique({ where: { id: tripId } });
  if (!trip) throw new AppError('Trip not found', 404, 'NOT_FOUND');
  if (trip.driverId !== actor.id && !isManagerRole(actor.role)) {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }

  const ended = await prisma.busTrip.update({
    where: { id: tripId },
    data: {
      status: BusTripStatus.COMPLETED,
      endedAt: new Date(),
      lastLatitude: null,
      lastLongitude: null,
    },
  });
  lastLocationUpdateMs.delete(tripId);

  getIO()?.to(`transport:route:${trip.routeId}`).emit('transport:trip:ended', {
    tripId: trip.id,
    routeId: trip.routeId,
    endedAt: ended.endedAt,
  });

  return ended;
}

export async function listTrips(user: AuthUser) {
  const where: Prisma.BusTripWhereInput =
    isManagerRole(user.role) || user.role === Role.BUS_DRIVER
      ? {}
      : {
          status: BusTripStatus.IN_PROGRESS,
          route: { subscriptions: { some: { userId: user.id } } },
        };

  return prisma.busTrip.findMany({
    where,
    include: {
      route: {
        include: { stops: { orderBy: { sequence: 'asc' } } },
      },
      bus: { select: { id: true, label: true, numberPlate: true, capacity: true } },
      driver: { select: { id: true, name: true } },
      nextStop: { select: { id: true, name: true, sequence: true } },
      _count: { select: { boardingLogs: true } },
    },
    orderBy: { startedAt: 'desc' },
    take: 50,
  });
}

export async function boardPassenger(actor: AuthUser, tripId: string, token: string) {
  if (!isDriverOrManagerRole(actor.role)) {
    throw new AppError('Only drivers or managers can scan boarding passes', 403, 'FORBIDDEN');
  }

  const trip = await prisma.busTrip.findUnique({
    where: { id: tripId },
    include: {
      bus: { select: { id: true, capacity: true, label: true } },
      _count: { select: { boardingLogs: true } },
    },
  });
  if (!trip) throw new AppError('Trip not found', 404, 'NOT_FOUND');
  if (trip.status !== BusTripStatus.IN_PROGRESS) {
    throw new AppError('Cannot board on a trip that is not in progress', 400, 'TRIP_NOT_ACTIVE');
  }

  const verified = verifyBusPassToken(token);
  if (!verified.ok) {
    throw new AppError(`Invalid QR pass: ${verified.reason}`, 400, 'INVALID_QR_PASS');
  }

  const pass = await prisma.busPass.findUnique({
    where: { id: verified.payload.pid },
    include: {
      user: { select: { id: true, name: true, email: true, rollNumber: true } },
      stop: { select: { id: true, name: true } },
    },
  });
  if (!pass || pass.tokenNonce !== verified.payload.n) {
    throw new AppError('Pass not found or token revoked', 404, 'INVALID_QR_PASS');
  }
  if (pass.status !== BusPassStatus.APPROVED) {
    throw new AppError(`Pass status is ${pass.status}`, 400, 'PASS_NOT_APPROVED');
  }
  if (pass.validUntil && pass.validUntil.getTime() < Date.now()) {
    throw new AppError('Pass has expired', 400, 'PASS_EXPIRED');
  }
  if (pass.routeId !== trip.routeId) {
    throw new AppError('This bus pass is for a different route', 400, 'WRONG_ROUTE');
  }

  const existingLog = await prisma.busBoardingLog.findUnique({
    where: { tripId_passId: { tripId, passId: pass.id } },
  });
  if (existingLog) {
    return {
      alreadyBoarded: true,
      passenger: pass.user,
      stop: pass.stop,
      boardedCount: trip._count.boardingLogs,
      capacity: trip.bus.capacity,
    };
  }

  await prisma.busBoardingLog.create({
    data: {
      tripId,
      passId: pass.id,
      userId: pass.userId,
      scannedById: actor.id,
    },
  });

  const boardedCount = trip._count.boardingLogs + 1;
  return {
    alreadyBoarded: false,
    passenger: pass.user,
    stop: pass.stop,
    boardedCount,
    capacity: trip.bus.capacity,
  };
}

export async function sendTransportAnnouncement(input: AnnouncementInput) {
  const subs = await prisma.busRouteSubscription.findMany({
    where: input.routeId ? { routeId: input.routeId } : {},
    select: { userId: true },
  });
  const recipientIds = [...new Set(subs.map((s) => s.userId))];
  if (recipientIds.length > 0) {
    await notify(recipientIds, {
      type: 'TRANSPORT',
      title: `[${input.category}] ${input.title}`,
      body: input.body,
      link: '/transport',
      metadata: { routeId: input.routeId ?? null, category: input.category },
    });
  }
  return { notifiedCount: recipientIds.length };
}

export async function createIncident(user: AuthUser, input: CreateIncidentInput) {
  return prisma.busIncident.create({
    data: {
      tripId: input.tripId ?? null,
      routeId: input.routeId ?? null,
      reporterId: user.id,
      category: input.category,
      title: input.title,
      description: input.description,
    },
    include: {
      reporter: { select: { id: true, name: true, role: true } },
    },
  });
}

export async function listIncidents(user: AuthUser) {
  const where: Prisma.BusIncidentWhereInput = isManagerRole(user.role)
    ? {}
    : { reporterId: user.id };
  return prisma.busIncident.findMany({
    where,
    include: {
      reporter: { select: { id: true, name: true, email: true, role: true } },
      reviewedBy: { select: { id: true, name: true } },
      trip: { select: { id: true, route: { select: { code: true, name: true } } } },
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function reviewIncident(actor: AuthUser, id: string, input: ReviewIncidentInput) {
  const incident = await prisma.busIncident.findUnique({ where: { id } });
  if (!incident) throw new AppError('Incident not found', 404, 'NOT_FOUND');

  const updated = await prisma.busIncident.update({
    where: { id },
    data: {
      status: input.status,
      resolutionNote: input.resolutionNote,
      reviewedById: actor.id,
      reviewedAt: new Date(),
    },
  });

  void notify([incident.reporterId], {
    type: 'TRANSPORT',
    title: `Bus incident updated: ${incident.title}`,
    body: `Status changed to ${input.status}${input.resolutionNote ? ` — ${input.resolutionNote}` : ''}.`,
    link: '/transport',
  }).catch(() => {});

  return updated;
}

export async function getTransportReportSummary() {
  const [routes, passCounts, trips, openIncidents] = await Promise.all([
    prisma.busRoute.findMany({
      include: {
        _count: {
          select: {
            subscriptions: true,
            passes: true,
            trips: true,
          },
        },
        passes: {
          select: { status: true },
        },
        trips: {
          select: { delayMinutes: true, status: true },
        },
      },
      orderBy: { code: 'asc' },
    }),
    prisma.busPass.groupBy({
      by: ['status'],
      _count: { _all: true },
    }),
    prisma.busTrip.findMany({
      select: { delayMinutes: true, status: true },
    }),
    prisma.busIncident.count({ where: { status: { in: ['OPEN', 'UNDER_REVIEW'] } } }),
  ]);

  const totalTrips = trips.length;
  const onTimeTrips = trips.filter((t) => t.delayMinutes <= 5).length;
  const onTimeRate = totalTrips > 0 ? Math.round((onTimeTrips / totalTrips) * 100) : 100;

  return {
    passCounts: Object.fromEntries(passCounts.map((p) => [p.status, p._count._all])),
    totalTrips,
    onTimeTrips,
    onTimeRate,
    openIncidents,
    routes: routes.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      subscribers: r._count.subscriptions,
      totalPasses: r._count.passes,
      approvedPasses: r.passes.filter((p) => p.status === BusPassStatus.APPROVED).length,
      waitlistedPasses: r.passes.filter((p) => p.status === BusPassStatus.WAITLISTED).length,
      tripsCount: r._count.trips,
      avgDelayMinutes:
        r.trips.length > 0
          ? Math.round(r.trips.reduce((acc, t) => acc + t.delayMinutes, 0) / r.trips.length)
          : 0,
    })),
  };
}

export async function exportTransportReportCsv(): Promise<string> {
  const summary = await getTransportReportSummary();
  const header = [
    'Route Code',
    'Route Name',
    'Subscribers',
    'Approved Passes',
    'Waitlisted Passes',
    'Trips Completed/Started',
    'Avg Delay (min)',
  ].join(',');
  const rows = summary.routes.map((r) =>
    [
      `"${r.code.replace(/"/g, '""')}"`,
      `"${r.name.replace(/"/g, '""')}"`,
      r.subscribers,
      r.approvedPasses,
      r.waitlistedPasses,
      r.tripsCount,
      r.avgDelayMinutes,
    ].join(','),
  );
  return [header, ...rows].join('\n');
}
