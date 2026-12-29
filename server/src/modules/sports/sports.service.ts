import crypto from 'node:crypto';
import QRCode from 'qrcode';
import {
  EquipmentLoanStatus,
  Role,
  SportsBookingStatus,
  type Prisma,
  type SportFacilityType,
} from '@prisma/client';
import { prisma } from '../../config/db.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import {
  persistUploadedFile,
  removeStoredFile,
  SPORTS_IMAGE_POLICY,
} from '../../utils/storage.util.js';
import { notify } from '../notifications/notifications.service.js';
import type {
  CreateBlockInput,
  CreateEquipmentInput,
  CreateFacilityInput,
  CreateLoanInput,
  CreateSportsBookingInput,
  RescheduleSportsBookingInput,
  UpdateEquipmentInput,
  UpdateFacilityInput,
} from './sports.validation.js';

export interface SportsQrPayload {
  bid: string;
  uid: string;
  n: string;
  exp: number;
}

export function getSportsLimits() {
  const maxPerDay = Number.parseInt(process.env.SPORTS_MAX_BOOKINGS_PER_DAY || '2', 10);
  const maxPerWeek = Number.parseInt(process.env.SPORTS_MAX_BOOKINGS_PER_WEEK || '6', 10);
  const cancelCutoffHours = Number.parseFloat(process.env.SPORTS_CANCEL_CUTOFF_HOURS || '2');
  const noShowThreshold = Number.parseInt(process.env.SPORTS_NOSHOW_THRESHOLD || '3', 10);
  const restrictionDays = Number.parseInt(process.env.SPORTS_RESTRICTION_DAYS || '7', 10);

  return {
    maxPerDay: Number.isFinite(maxPerDay) && maxPerDay > 0 ? maxPerDay : 2,
    maxPerWeek: Number.isFinite(maxPerWeek) && maxPerWeek > 0 ? maxPerWeek : 6,
    cancelCutoffHours:
      Number.isFinite(cancelCutoffHours) && cancelCutoffHours >= 0 ? cancelCutoffHours : 2,
    noShowThreshold: Number.isFinite(noShowThreshold) && noShowThreshold > 0 ? noShowThreshold : 3,
    restrictionDays: Number.isFinite(restrictionDays) && restrictionDays > 0 ? restrictionDays : 7,
  };
}

function getQrSigningSecret(): string {
  const configured = process.env.SPORTS_QR_SECRET?.trim() || process.env.JWT_ACCESS_SECRET?.trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === 'production') {
    throw new AppError(
      'SPORTS_QR_SECRET or JWT_ACCESS_SECRET must be configured in production',
      500,
      'SERVER_CONFIG_ERROR',
    );
  }
  return 'campusly_sports_qr_dev_secret_change_in_prod';
}

export function signSportsQrToken(payload: SportsQrPayload): string {
  const secret = getQrSigningSecret();
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySportsQrToken(
  token: string,
  nowMs: number = Date.now(),
):
  | { ok: true; payload: SportsQrPayload }
  | { ok: false; reason: 'MALFORMED' | 'INVALID_SIGNATURE' | 'EXPIRED' } {
  const parts = token.trim().split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { ok: false, reason: 'MALFORMED' };
  }
  const [encoded, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getQrSigningSecret())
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

  let payload: SportsQrPayload;
  try {
    payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SportsQrPayload;
  } catch {
    return { ok: false, reason: 'MALFORMED' };
  }

  if (!payload.bid || !payload.uid || !payload.n || typeof payload.exp !== 'number') {
    return { ok: false, reason: 'MALFORMED' };
  }

  if (payload.exp * 1000 < nowMs) {
    return { ok: false, reason: 'EXPIRED' };
  }

  return { ok: true, payload };
}

function isSportsStaffOrAdmin(role: Role): boolean {
  return role === Role.SPORTS_STAFF || role === Role.ADMIN;
}

function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((v) => Number.parseInt(v, 10));
  return h * 60 + m;
}

function formatMinutesToTime(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function toUtcDateStart(dateInput: Date | string): Date {
  const d =
    typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)
      ? new Date(`${dateInput}T00:00:00.000Z`)
      : new Date(dateInput);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function getUtcWeekBounds(dateInput: Date): { start: Date; end: Date } {
  const dayStart = toUtcDateStart(dateInput);
  const utcDay = dayStart.getUTCDay();
  const diffToMonday = utcDay === 0 ? -6 : 1 - utcDay;
  const start = new Date(dayStart.getTime() + diffToMonday * 24 * 60 * 60 * 1000);
  const end = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);
  return { start, end };
}

function assertWithinCutoff(startTime: Date, actionLabel: string): void {
  const { cancelCutoffHours } = getSportsLimits();
  const cutoffMs = cancelCutoffHours * 60 * 60 * 1000;
  if (startTime.getTime() - Date.now() < cutoffMs) {
    throw new AppError(
      `Bookings can only be ${actionLabel} at least ${cancelCutoffHours} hours before start time.`,
      400,
      'CUTOFF_PASSED',
    );
  }
}

// =============================================================================
// Facilities & Maintenance Blocks
// =============================================================================

export async function listFacilities(
  authUser: AuthUser,
  query: { sportType?: SportFacilityType; includeInactive?: boolean },
) {
  const canSeeInactive = isSportsStaffOrAdmin(authUser.role) && Boolean(query.includeInactive);
  const where: Prisma.SportsFacilityWhereInput = {
    ...(query.sportType ? { sportType: query.sportType } : {}),
    ...(canSeeInactive ? {} : { isActive: true }),
  };

  return prisma.sportsFacility.findMany({
    where,
    include: {
      maintenanceBlocks: {
        where: { endDate: { gte: toUtcDateStart(new Date()) } },
        orderBy: { startDate: 'asc' },
      },
    },
    orderBy: [{ sportType: 'asc' }, { name: 'asc' }],
  });
}

export async function getFacilityById(id: string) {
  const facility = await prisma.sportsFacility.findUnique({
    where: { id },
    include: {
      maintenanceBlocks: {
        orderBy: { startDate: 'asc' },
      },
    },
  });
  if (!facility) {
    throw new AppError('Sports facility not found', 404, 'FACILITY_NOT_FOUND');
  }
  return facility;
}

export async function createFacility(
  authUser: AuthUser,
  input: CreateFacilityInput,
  photo?: Express.Multer.File,
) {
  const storedPhoto = photo ? await persistUploadedFile(photo, SPORTS_IMAGE_POLICY) : null;
  return prisma.sportsFacility.create({
    data: {
      name: input.name,
      sportType: input.sportType,
      description: input.description ?? null,
      location: input.location ?? null,
      rules: input.rules ?? null,
      openTime: input.openTime,
      closeTime: input.closeTime,
      slotDurationMinutes: input.slotDurationMinutes,
      capacityPerSlot: input.capacityPerSlot,
      isActive: input.isActive ?? true,
      createdById: authUser.id,
      ...(storedPhoto
        ? {
            photoUrl: storedPhoto.url,
            photoName: storedPhoto.name,
            photoMimeType: storedPhoto.mimeType,
          }
        : {}),
    },
  });
}

export async function updateFacility(
  id: string,
  input: UpdateFacilityInput,
  photo?: Express.Multer.File,
) {
  const existing = await prisma.sportsFacility.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Sports facility not found', 404, 'FACILITY_NOT_FOUND');
  }

  const nextOpen = input.openTime ?? existing.openTime;
  const nextClose = input.closeTime ?? existing.closeTime;
  if (nextClose <= nextOpen) {
    throw new AppError('closeTime must be after openTime', 400, 'INVALID_HOURS');
  }

  let photoData: Prisma.SportsFacilityUpdateInput = {};
  if (photo) {
    const stored = await persistUploadedFile(photo, SPORTS_IMAGE_POLICY);
    if (existing.photoUrl) {
      await removeStoredFile(existing.photoUrl);
    }
    photoData = {
      photoUrl: stored.url,
      photoName: stored.name,
      photoMimeType: stored.mimeType,
    };
  }

  return prisma.sportsFacility.update({
    where: { id },
    data: {
      ...input,
      ...photoData,
    },
  });
}

export async function deleteFacility(id: string) {
  const existing = await prisma.sportsFacility.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Sports facility not found', 404, 'FACILITY_NOT_FOUND');
  }
  await prisma.sportsFacility.delete({ where: { id } });
  if (existing.photoUrl) {
    await removeStoredFile(existing.photoUrl);
  }
  return { id, deleted: true };
}

export async function addMaintenanceBlock(
  authUser: AuthUser,
  facilityId: string,
  input: CreateBlockInput,
) {
  const facility = await prisma.sportsFacility.findUnique({ where: { id: facilityId } });
  if (!facility) {
    throw new AppError('Sports facility not found', 404, 'FACILITY_NOT_FOUND');
  }

  const startDate = toUtcDateStart(input.startDate);
  const endDate = new Date(`${input.endDate}T23:59:59.999Z`);

  return prisma.sportsFacilityBlock.create({
    data: {
      facilityId,
      startDate,
      endDate,
      reason: input.reason ?? 'Scheduled maintenance',
      createdById: authUser.id,
    },
  });
}

export async function removeMaintenanceBlock(facilityId: string, blockId: string) {
  const existing = await prisma.sportsFacilityBlock.findFirst({
    where: { id: blockId, facilityId },
  });
  if (!existing) {
    throw new AppError('Maintenance block not found', 404, 'BLOCK_NOT_FOUND');
  }
  await prisma.sportsFacilityBlock.delete({ where: { id: blockId } });
  return { id: blockId, deleted: true };
}

// =============================================================================
// Availability & Slot Bookings
// =============================================================================

export async function getFacilityAvailability(facilityId: string, dateStr: string) {
  const facility = await prisma.sportsFacility.findUnique({
    where: { id: facilityId },
    include: {
      maintenanceBlocks: true,
    },
  });
  if (!facility) {
    throw new AppError('Sports facility not found', 404, 'FACILITY_NOT_FOUND');
  }

  const dayStart = toUtcDateStart(dateStr);
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);

  const activeBlock = facility.maintenanceBlocks.find(
    (b) =>
      b.startDate.getTime() <= dayEnd.getTime() - 1 && b.endDate.getTime() >= dayStart.getTime(),
  );

  const bookings = await prisma.sportsBooking.findMany({
    where: {
      facilityId,
      bookingDate: dayStart,
      status: { in: [SportsBookingStatus.BOOKED, SportsBookingStatus.CHECKED_IN] },
    },
    select: {
      id: true,
      startTime: true,
      endTime: true,
      partySize: true,
      status: true,
    },
  });

  const openMin = parseTimeToMinutes(facility.openTime);
  const closeMin = parseTimeToMinutes(facility.closeTime);
  const step = facility.slotDurationMinutes;
  const nowMs = Date.now();

  const slots: Array<{
    startTime: string;
    endTime: string;
    label: string;
    bookedCount: number;
    capacity: number;
    availableSpots: number;
    status: 'AVAILABLE' | 'FULL' | 'BLOCKED' | 'PAST';
  }> = [];

  for (let m = openMin; m + step <= closeMin; m += step) {
    const startDt = new Date(dayStart.getTime() + m * 60 * 1000);
    const endDt = new Date(dayStart.getTime() + (m + step) * 60 * 1000);
    const overlapping = bookings.filter(
      (b) => b.startTime.getTime() < endDt.getTime() && b.endTime.getTime() > startDt.getTime(),
    );
    const bookedCount = overlapping.reduce((acc, b) => acc + b.partySize, 0);
    const availableSpots = Math.max(0, facility.capacityPerSlot - bookedCount);

    let status: 'AVAILABLE' | 'FULL' | 'BLOCKED' | 'PAST' = 'AVAILABLE';
    if (activeBlock || !facility.isActive) {
      status = 'BLOCKED';
    } else if (endDt.getTime() <= nowMs) {
      status = 'PAST';
    } else if (availableSpots <= 0) {
      status = 'FULL';
    }

    slots.push({
      startTime: startDt.toISOString(),
      endTime: endDt.toISOString(),
      label: `${formatMinutesToTime(m)} - ${formatMinutesToTime(m + step)}`,
      bookedCount,
      capacity: facility.capacityPerSlot,
      availableSpots,
      status,
    });
  }

  return {
    facility: {
      id: facility.id,
      name: facility.name,
      sportType: facility.sportType,
      location: facility.location,
      openTime: facility.openTime,
      closeTime: facility.closeTime,
      slotDurationMinutes: facility.slotDurationMinutes,
      capacityPerSlot: facility.capacityPerSlot,
      isActive: facility.isActive,
    },
    date: dateStr,
    blockedReason: activeBlock?.reason ?? null,
    slots,
  };
}

export async function getActiveRestriction(userId: string, now: Date = new Date()) {
  return prisma.sportsRestriction.findFirst({
    where: {
      userId,
      isActive: true,
      endsAt: { gt: now },
    },
    orderBy: { endsAt: 'desc' },
  });
}

export async function createSportsBooking(authUser: AuthUser, input: CreateSportsBookingInput) {
  const startDt = new Date(input.startTime);
  const endDt = new Date(input.endTime);

  if (startDt.getTime() <= Date.now()) {
    throw new AppError('Booking start time must be in the future.', 400, 'PAST_SLOT');
  }

  const bookingDate = toUtcDateStart(startDt);
  const limits = getSportsLimits();

  // Deduplicate group members excluding the requester
  const uniqueMemberIds = Array.from(
    new Set((input.memberIds ?? []).filter((id) => id !== authUser.id)),
  );
  const isGroup = Boolean(input.isGroup || uniqueMemberIds.length > 0);
  const partySize = 1 + uniqueMemberIds.length;

  const created = await prisma.$transaction(async (tx) => {
    const restriction = await tx.sportsRestriction.findFirst({
      where: {
        userId: authUser.id,
        isActive: true,
        endsAt: { gt: new Date() },
      },
    });
    if (restriction) {
      throw new AppError(
        `Sports booking restricted until ${restriction.endsAt.toISOString().slice(0, 10)}: ${restriction.reason}`,
        403,
        'BOOKING_RESTRICTED',
      );
    }

    const facility = await tx.sportsFacility.findUnique({
      where: { id: input.facilityId },
      include: { maintenanceBlocks: true },
    });
    if (!facility || !facility.isActive) {
      throw new AppError('Sports facility is not available.', 404, 'FACILITY_NOT_FOUND');
    }

    // Check maintenance block
    const dayEnd = new Date(bookingDate.getTime() + 24 * 60 * 60 * 1000 - 1);
    const blocked = facility.maintenanceBlocks.find(
      (b) =>
        b.startDate.getTime() <= dayEnd.getTime() && b.endDate.getTime() >= bookingDate.getTime(),
    );
    if (blocked) {
      throw new AppError(
        `Facility is closed for maintenance: ${blocked.reason || 'Maintenance block'}`,
        409,
        'FACILITY_BLOCKED',
      );
    }

    if (partySize > facility.capacityPerSlot) {
      throw new AppError(
        `Party size (${partySize}) exceeds slot capacity (${facility.capacityPerSlot}).`,
        400,
        'CAPACITY_EXCEEDED',
      );
    }

    // Validate team members exist and are active
    if (uniqueMemberIds.length > 0) {
      const validUsers = await tx.user.findMany({
        where: { id: { in: uniqueMemberIds }, isActive: true },
        select: { id: true },
      });
      if (validUsers.length !== uniqueMemberIds.length) {
        throw new AppError(
          'One or more selected team members are not registered active users.',
          400,
          'INVALID_TEAM_MEMBERS',
        );
      }
    }

    // Prevent double booking for this user on overlapping slot
    const userOverlap = await tx.sportsBooking.findFirst({
      where: {
        userId: authUser.id,
        status: { in: [SportsBookingStatus.BOOKED, SportsBookingStatus.CHECKED_IN] },
        startTime: { lt: endDt },
        endTime: { gt: startDt },
      },
    });
    if (userOverlap) {
      throw new AppError(
        'You already have a sports booking overlapping this time slot.',
        409,
        'DOUBLE_BOOKING',
      );
    }

    // Daily limit check
    const nextDay = new Date(bookingDate.getTime() + 24 * 60 * 60 * 1000);
    const dailyCount = await tx.sportsBooking.count({
      where: {
        userId: authUser.id,
        bookingDate: { gte: bookingDate, lt: nextDay },
        status: {
          in: [
            SportsBookingStatus.BOOKED,
            SportsBookingStatus.CHECKED_IN,
            SportsBookingStatus.COMPLETED,
          ],
        },
      },
    });
    if (dailyCount >= limits.maxPerDay) {
      throw new AppError(
        `Daily booking limit reached (${limits.maxPerDay} bookings per day).`,
        429,
        'DAILY_LIMIT_REACHED',
      );
    }

    // Weekly limit check
    const week = getUtcWeekBounds(startDt);
    const weeklyCount = await tx.sportsBooking.count({
      where: {
        userId: authUser.id,
        bookingDate: { gte: week.start, lt: week.end },
        status: {
          in: [
            SportsBookingStatus.BOOKED,
            SportsBookingStatus.CHECKED_IN,
            SportsBookingStatus.COMPLETED,
          ],
        },
      },
    });
    if (weeklyCount >= limits.maxPerWeek) {
      throw new AppError(
        `Weekly booking limit reached (${limits.maxPerWeek} bookings per week).`,
        429,
        'WEEKLY_LIMIT_REACHED',
      );
    }

    // Slot capacity check
    const existingSlotBookings = await tx.sportsBooking.findMany({
      where: {
        facilityId: facility.id,
        status: { in: [SportsBookingStatus.BOOKED, SportsBookingStatus.CHECKED_IN] },
        startTime: { lt: endDt },
        endTime: { gt: startDt },
      },
      select: { partySize: true },
    });
    const usedSpots = existingSlotBookings.reduce((acc, b) => acc + b.partySize, 0);
    if (usedSpots + partySize > facility.capacityPerSlot) {
      throw new AppError(
        `Not enough spots left in this slot (${Math.max(0, facility.capacityPerSlot - usedSpots)} remaining).`,
        409,
        'SLOT_FULL',
      );
    }

    return tx.sportsBooking.create({
      data: {
        facilityId: facility.id,
        userId: authUser.id,
        bookingDate,
        startTime: startDt,
        endTime: endDt,
        isGroup,
        partySize,
        notes: input.notes ?? null,
        checkInNonce: crypto.randomBytes(16).toString('hex'),
        members:
          uniqueMemberIds.length > 0
            ? {
                create: uniqueMemberIds.map((memberId) => ({ userId: memberId })),
              }
            : undefined,
      },
      include: {
        facility: { select: { id: true, name: true, sportType: true, location: true } },
        user: { select: { id: true, name: true, email: true, rollNumber: true } },
        members: { include: { user: { select: { id: true, name: true, email: true } } } },
      },
    });
  });

  if (uniqueMemberIds.length > 0) {
    void notify(uniqueMemberIds, {
      type: 'SPORTS',
      title: `Added to group booking: ${created.facility.name}`,
      body: `You were added to a ${created.facility.name} booking on ${startDt.toISOString().slice(0, 10)}.`,
      link: '/sports',
      metadata: { bookingId: created.id },
    }).catch(() => {});
  }

  return created;
}

export async function listMyBookings(authUser: AuthUser) {
  const [bookings, restriction] = await Promise.all([
    prisma.sportsBooking.findMany({
      where: {
        OR: [{ userId: authUser.id }, { members: { some: { userId: authUser.id } } }],
      },
      include: {
        facility: { select: { id: true, name: true, sportType: true, location: true } },
        user: { select: { id: true, name: true, email: true } },
        members: { include: { user: { select: { id: true, name: true, email: true } } } },
      },
      orderBy: { startTime: 'desc' },
    }),
    getActiveRestriction(authUser.id),
  ]);

  return {
    bookings,
    activeRestriction: restriction,
    limits: getSportsLimits(),
  };
}

export async function getBookingQr(authUser: AuthUser, bookingId: string) {
  const booking = await prisma.sportsBooking.findUnique({
    where: { id: bookingId },
    include: {
      facility: { select: { name: true, sportType: true, location: true } },
      members: { select: { userId: true } },
    },
  });
  if (!booking) {
    throw new AppError('Booking not found', 404, 'BOOKING_NOT_FOUND');
  }

  const isMember = booking.members.some((m) => m.userId === authUser.id);
  if (booking.userId !== authUser.id && !isMember && !isSportsStaffOrAdmin(authUser.role)) {
    throw new AppError('Access denied', 403, 'FORBIDDEN');
  }

  const exp = Math.floor(booking.endTime.getTime() / 1000) + 3600;
  const token = signSportsQrToken({
    bid: booking.id,
    uid: booking.userId,
    n: booking.checkInNonce,
    exp,
  });

  const qrDataUrl = await QRCode.toDataURL(token, {
    width: 240,
    margin: 1,
    errorCorrectionLevel: 'M',
  });

  return { bookingId: booking.id, token, qrDataUrl, facility: booking.facility };
}

export async function cancelSportsBooking(authUser: AuthUser, bookingId: string) {
  const booking = await prisma.sportsBooking.findUnique({ where: { id: bookingId } });
  if (!booking) {
    throw new AppError('Booking not found', 404, 'BOOKING_NOT_FOUND');
  }

  const isOwner = booking.userId === authUser.id;
  if (!isOwner && !isSportsStaffOrAdmin(authUser.role)) {
    throw new AppError('Access denied', 403, 'FORBIDDEN');
  }

  if (booking.status !== SportsBookingStatus.BOOKED) {
    throw new AppError('Only active booked slots can be cancelled.', 400, 'INVALID_STATUS');
  }

  if (isOwner && !isSportsStaffOrAdmin(authUser.role)) {
    assertWithinCutoff(booking.startTime, 'cancelled');
  }

  return prisma.sportsBooking.update({
    where: { id: bookingId },
    data: { status: SportsBookingStatus.CANCELLED, cancelledAt: new Date() },
  });
}

export async function rescheduleSportsBooking(
  authUser: AuthUser,
  bookingId: string,
  input: RescheduleSportsBookingInput,
) {
  const startDt = new Date(input.startTime);
  const endDt = new Date(input.endTime);
  if (startDt.getTime() <= Date.now()) {
    throw new AppError('New slot must be in the future.', 400, 'PAST_SLOT');
  }

  return prisma.$transaction(async (tx) => {
    const booking = await tx.sportsBooking.findUnique({
      where: { id: bookingId },
      include: { facility: { include: { maintenanceBlocks: true } } },
    });
    if (!booking) {
      throw new AppError('Booking not found', 404, 'BOOKING_NOT_FOUND');
    }
    if (booking.userId !== authUser.id && !isSportsStaffOrAdmin(authUser.role)) {
      throw new AppError('Access denied', 403, 'FORBIDDEN');
    }
    if (booking.status !== SportsBookingStatus.BOOKED) {
      throw new AppError('Only active bookings can be rescheduled.', 400, 'INVALID_STATUS');
    }
    if (!isSportsStaffOrAdmin(authUser.role)) {
      assertWithinCutoff(booking.startTime, 'rescheduled');
    }

    const newDate = toUtcDateStart(startDt);
    const dayEnd = new Date(newDate.getTime() + 24 * 60 * 60 * 1000 - 1);
    const blocked = booking.facility.maintenanceBlocks.find(
      (b) => b.startDate.getTime() <= dayEnd.getTime() && b.endDate.getTime() >= newDate.getTime(),
    );
    if (blocked) {
      throw new AppError(
        'Facility is blocked for maintenance on that date.',
        409,
        'FACILITY_BLOCKED',
      );
    }

    const overlap = await tx.sportsBooking.findFirst({
      where: {
        id: { not: booking.id },
        userId: booking.userId,
        status: { in: [SportsBookingStatus.BOOKED, SportsBookingStatus.CHECKED_IN] },
        startTime: { lt: endDt },
        endTime: { gt: startDt },
      },
    });
    if (overlap) {
      throw new AppError(
        'You already have another booking in this time slot.',
        409,
        'DOUBLE_BOOKING',
      );
    }

    const slotBookings = await tx.sportsBooking.findMany({
      where: {
        id: { not: booking.id },
        facilityId: booking.facilityId,
        status: { in: [SportsBookingStatus.BOOKED, SportsBookingStatus.CHECKED_IN] },
        startTime: { lt: endDt },
        endTime: { gt: startDt },
      },
      select: { partySize: true },
    });
    const used = slotBookings.reduce((acc, b) => acc + b.partySize, 0);
    if (used + booking.partySize > booking.facility.capacityPerSlot) {
      throw new AppError('Selected slot does not have enough capacity.', 409, 'SLOT_FULL');
    }

    return tx.sportsBooking.update({
      where: { id: bookingId },
      data: {
        bookingDate: newDate,
        startTime: startDt,
        endTime: endDt,
      },
      include: {
        facility: { select: { id: true, name: true, sportType: true, location: true } },
      },
    });
  });
}

export async function listStaffBookings(query: { date?: string; facilityId?: string }) {
  const dateStr = query.date || new Date().toISOString().slice(0, 10);
  const dayStart = toUtcDateStart(dateStr);

  return prisma.sportsBooking.findMany({
    where: {
      bookingDate: dayStart,
      ...(query.facilityId ? { facilityId: query.facilityId } : {}),
    },
    include: {
      facility: { select: { id: true, name: true, sportType: true, location: true } },
      user: { select: { id: true, name: true, email: true, rollNumber: true } },
      members: { include: { user: { select: { id: true, name: true, email: true } } } },
    },
    orderBy: [{ startTime: 'asc' }, { createdAt: 'asc' }],
  });
}

export async function checkInBooking(staff: AuthUser, bookingId: string) {
  const booking = await prisma.sportsBooking.findUnique({
    where: { id: bookingId },
    include: { facility: { select: { name: true } } },
  });
  if (!booking) {
    throw new AppError('Booking not found', 404, 'BOOKING_NOT_FOUND');
  }
  if (booking.status === SportsBookingStatus.CHECKED_IN) {
    return booking;
  }
  if (booking.status !== SportsBookingStatus.BOOKED) {
    throw new AppError(`Cannot check in a ${booking.status} booking.`, 400, 'INVALID_STATUS');
  }

  return prisma.sportsBooking.update({
    where: { id: bookingId },
    data: {
      status: SportsBookingStatus.CHECKED_IN,
      checkedInAt: new Date(),
      checkedInById: staff.id,
    },
    include: {
      facility: { select: { id: true, name: true, sportType: true } },
      user: { select: { id: true, name: true, email: true, rollNumber: true } },
    },
  });
}

export async function checkInBookingByQr(staff: AuthUser, token: string) {
  const verified = verifySportsQrToken(token);
  if (!verified.ok) {
    throw new AppError(`Invalid QR code (${verified.reason}).`, 400, `QR_${verified.reason}`);
  }

  const booking = await prisma.sportsBooking.findUnique({
    where: { id: verified.payload.bid },
  });
  if (
    !booking ||
    booking.checkInNonce !== verified.payload.n ||
    booking.userId !== verified.payload.uid
  ) {
    throw new AppError('QR token does not match any active booking.', 404, 'QR_MISMATCH');
  }

  return checkInBooking(staff, booking.id);
}

export async function markBookingNoShow(staff: AuthUser, bookingId: string) {
  const limits = getSportsLimits();

  const result = await prisma.$transaction(async (tx) => {
    const booking = await tx.sportsBooking.findUnique({
      where: { id: bookingId },
      include: { facility: { select: { name: true } } },
    });
    if (!booking) {
      throw new AppError('Booking not found', 404, 'BOOKING_NOT_FOUND');
    }
    if (booking.status !== SportsBookingStatus.BOOKED) {
      throw new AppError(
        'Only BOOKED reservations can be marked as NO_SHOW.',
        400,
        'INVALID_STATUS',
      );
    }

    const updated = await tx.sportsBooking.update({
      where: { id: bookingId },
      data: {
        status: SportsBookingStatus.NO_SHOW,
        noShowMarkedAt: new Date(),
        noShowMarkedById: staff.id,
      },
      include: {
        facility: { select: { name: true } },
        user: { select: { id: true, name: true, email: true } },
      },
    });

    const lookback = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const noShowCount = await tx.sportsBooking.count({
      where: {
        userId: booking.userId,
        status: SportsBookingStatus.NO_SHOW,
        noShowMarkedAt: { gte: lookback },
      },
    });

    let restriction = null;
    if (noShowCount >= limits.noShowThreshold) {
      const endsAt = new Date(Date.now() + limits.restrictionDays * 24 * 60 * 60 * 1000);
      const existingActive = await tx.sportsRestriction.findFirst({
        where: {
          userId: booking.userId,
          isActive: true,
          endsAt: { gt: new Date() },
        },
      });
      if (!existingActive) {
        restriction = await tx.sportsRestriction.create({
          data: {
            userId: booking.userId,
            reason: `Automatic restriction after ${noShowCount} no-shows within 30 days.`,
            noShowCount,
            endsAt,
            createdById: staff.id,
          },
        });
      }
    }

    return { booking: updated, noShowCount, restriction };
  });

  if (result.restriction) {
    void notify(result.booking.userId, {
      type: 'SPORTS',
      title: 'Sports booking temporarily restricted',
      body: `Due to ${result.noShowCount} no-shows, sports bookings are restricted until ${result.restriction.endsAt.toISOString().slice(0, 10)}.`,
      link: '/sports',
    }).catch(() => {});
  }

  return result;
}

export async function listRestrictions() {
  return prisma.sportsRestriction.findMany({
    where: { isActive: true, endsAt: { gt: new Date() } },
    include: { user: { select: { id: true, name: true, email: true, rollNumber: true } } },
    orderBy: { endsAt: 'desc' },
  });
}

export async function searchRegisteredUsers(q: string) {
  return prisma.user.findMany({
    where: {
      isActive: true,
      OR: [
        { name: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
        { rollNumber: { contains: q, mode: 'insensitive' } },
      ],
    },
    select: { id: true, name: true, email: true, rollNumber: true, role: true },
    take: 15,
    orderBy: { name: 'asc' },
  });
}

// =============================================================================
// Equipment Inventory & Loans
// =============================================================================

export async function listEquipment(
  authUser: AuthUser,
  query: { category?: string; includeInactive?: boolean },
) {
  const canSeeInactive = isSportsStaffOrAdmin(authUser.role) && Boolean(query.includeInactive);
  return prisma.sportsEquipment.findMany({
    where: {
      ...(query.category ? { category: { equals: query.category, mode: 'insensitive' } } : {}),
      ...(canSeeInactive ? {} : { isActive: true }),
    },
    orderBy: [{ category: 'asc' }, { name: 'asc' }],
  });
}

export async function createEquipment(input: CreateEquipmentInput, photo?: Express.Multer.File) {
  const storedPhoto = photo ? await persistUploadedFile(photo, SPORTS_IMAGE_POLICY) : null;
  return prisma.sportsEquipment.create({
    data: {
      name: input.name,
      category: input.category,
      description: input.description ?? null,
      totalQuantity: input.totalQuantity,
      availableQuantity: input.totalQuantity,
      condition: input.condition,
      defaultLoanHours: input.defaultLoanHours,
      isActive: input.isActive ?? true,
      ...(storedPhoto ? { photoUrl: storedPhoto.url } : {}),
    },
  });
}

export async function updateEquipment(
  id: string,
  input: UpdateEquipmentInput,
  photo?: Express.Multer.File,
) {
  const existing = await prisma.sportsEquipment.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Equipment item not found', 404, 'EQUIPMENT_NOT_FOUND');
  }

  let availableQuantity = existing.availableQuantity;
  if (input.totalQuantity !== undefined) {
    const delta = input.totalQuantity - existing.totalQuantity;
    availableQuantity = Math.max(0, existing.availableQuantity + delta);
  }

  let photoUrl = existing.photoUrl;
  if (photo) {
    const stored = await persistUploadedFile(photo, SPORTS_IMAGE_POLICY);
    if (existing.photoUrl) await removeStoredFile(existing.photoUrl);
    photoUrl = stored.url;
  }

  return prisma.sportsEquipment.update({
    where: { id },
    data: {
      ...input,
      availableQuantity,
      photoUrl,
    },
  });
}

export async function createEquipmentLoan(authUser: AuthUser, input: CreateLoanInput) {
  return prisma.$transaction(async (tx) => {
    const equipment = await tx.sportsEquipment.findUnique({
      where: { id: input.equipmentId },
    });
    if (!equipment || !equipment.isActive) {
      throw new AppError('Equipment not found or unavailable.', 404, 'EQUIPMENT_NOT_FOUND');
    }
    if (equipment.availableQuantity < input.quantity) {
      throw new AppError(
        `Only ${equipment.availableQuantity} unit(s) currently available.`,
        409,
        'INSUFFICIENT_STOCK',
      );
    }

    const dueAt = input.dueAt
      ? new Date(input.dueAt)
      : new Date(Date.now() + equipment.defaultLoanHours * 60 * 60 * 1000);
    if (dueAt.getTime() <= Date.now()) {
      throw new AppError('dueAt must be in the future.', 400, 'INVALID_DUE_DATE');
    }

    await tx.sportsEquipment.update({
      where: { id: equipment.id },
      data: { availableQuantity: { decrement: input.quantity } },
    });

    return tx.equipmentLoan.create({
      data: {
        equipmentId: equipment.id,
        userId: authUser.id,
        quantity: input.quantity,
        dueAt,
        notes: input.notes ?? null,
        status: EquipmentLoanStatus.RESERVED,
      },
      include: {
        equipment: { select: { id: true, name: true, category: true } },
        user: { select: { id: true, name: true, email: true } },
      },
    });
  });
}

export async function listMyLoans(authUser: AuthUser) {
  return prisma.equipmentLoan.findMany({
    where: { userId: authUser.id },
    include: {
      equipment: { select: { id: true, name: true, category: true } },
    },
    orderBy: { requestedAt: 'desc' },
  });
}

export async function listAllLoans(query: { status?: EquipmentLoanStatus; overdueOnly?: boolean }) {
  return prisma.equipmentLoan.findMany({
    where: {
      ...(query.status ? { status: query.status } : {}),
      ...(query.overdueOnly
        ? {
            OR: [
              { status: EquipmentLoanStatus.OVERDUE },
              {
                status: EquipmentLoanStatus.ISSUED,
                dueAt: { lt: new Date() },
              },
            ],
          }
        : {}),
    },
    include: {
      equipment: { select: { id: true, name: true, category: true } },
      user: { select: { id: true, name: true, email: true, rollNumber: true } },
    },
    orderBy: [{ dueAt: 'asc' }],
  });
}

export async function issueEquipmentLoan(staff: AuthUser, loanId: string) {
  const loan = await prisma.equipmentLoan.findUnique({
    where: { id: loanId },
    include: { equipment: { select: { name: true } } },
  });
  if (!loan) {
    throw new AppError('Loan not found', 404, 'LOAN_NOT_FOUND');
  }
  if (loan.status !== EquipmentLoanStatus.RESERVED) {
    throw new AppError('Only RESERVED loans can be issued.', 400, 'INVALID_STATUS');
  }

  const updated = await prisma.equipmentLoan.update({
    where: { id: loanId },
    data: {
      status: EquipmentLoanStatus.ISSUED,
      issuedAt: new Date(),
      issuedById: staff.id,
    },
    include: {
      equipment: { select: { id: true, name: true, category: true } },
      user: { select: { id: true, name: true, email: true } },
    },
  });

  void notify(loan.userId, {
    type: 'SPORTS',
    title: `Equipment issued: ${loan.equipment.name}`,
    body: `Please return ${loan.quantity} x ${loan.equipment.name} by ${loan.dueAt.toISOString().slice(0, 16).replace('T', ' ')} UTC.`,
    link: '/sports',
  }).catch(() => {});

  return updated;
}

export async function returnEquipmentLoan(staff: AuthUser, loanId: string) {
  return prisma.$transaction(async (tx) => {
    const loan = await tx.equipmentLoan.findUnique({ where: { id: loanId } });
    if (!loan) {
      throw new AppError('Loan not found', 404, 'LOAN_NOT_FOUND');
    }
    if (
      loan.status !== EquipmentLoanStatus.ISSUED &&
      loan.status !== EquipmentLoanStatus.OVERDUE &&
      loan.status !== EquipmentLoanStatus.RESERVED
    ) {
      throw new AppError('Loan is already closed.', 400, 'INVALID_STATUS');
    }

    await tx.sportsEquipment.update({
      where: { id: loan.equipmentId },
      data: { availableQuantity: { increment: loan.quantity } },
    });

    return tx.equipmentLoan.update({
      where: { id: loanId },
      data: {
        status: EquipmentLoanStatus.RETURNED,
        returnedAt: new Date(),
        returnedById: staff.id,
      },
      include: {
        equipment: { select: { id: true, name: true, category: true } },
        user: { select: { id: true, name: true, email: true } },
      },
    });
  });
}

export async function flagOverdueEquipment(now: Date = new Date()) {
  const overdueLoans = await prisma.equipmentLoan.findMany({
    where: {
      status: EquipmentLoanStatus.ISSUED,
      dueAt: { lt: now },
    },
    include: {
      equipment: { select: { name: true } },
    },
  });

  let flaggedCount = 0;
  for (const loan of overdueLoans) {
    await prisma.equipmentLoan.update({
      where: { id: loan.id },
      data: {
        status: EquipmentLoanStatus.OVERDUE,
        overdueNotifiedAt: loan.overdueNotifiedAt ?? now,
      },
    });
    flaggedCount += 1;

    if (!loan.overdueNotifiedAt) {
      void notify(loan.userId, {
        type: 'SPORTS',
        title: `Overdue equipment: ${loan.equipment.name}`,
        body: `Your borrowed ${loan.equipment.name} (qty ${loan.quantity}) is overdue. Please return it to the sports desk immediately.`,
        link: '/sports',
        metadata: { loanId: loan.id },
      }).catch(() => {});
    }
  }

  return { flaggedCount };
}

let sportsMaintenanceTimer: ReturnType<typeof setInterval> | null = null;

export function startSportsMaintenanceCron(): void {
  if (sportsMaintenanceTimer) return;
  const intervalMs = 15 * 60 * 1000;
  sportsMaintenanceTimer = setInterval(() => {
    void flagOverdueEquipment().catch(() => {});
  }, intervalMs);
  sportsMaintenanceTimer.unref();
}
