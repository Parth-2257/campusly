import {
  CarpoolReportStatus,
  CarpoolRequestStatus,
  CarpoolRideStatus,
  CarpoolVehicleType,
  Prisma,
} from '@prisma/client';
import { prisma } from '../../config/db.js';
import { emitUserNotification } from '../../config/socket.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import { createOrGetDirectConversation } from '../chat/chat.service.js';
import { notify } from '../notifications/notifications.service.js';
import type {
  CreateBlockInput,
  CreateCarpoolRatingInput,
  CreateCarpoolReportInput,
  CreateRequestInput,
  CreateRideInput,
  ListRidesQuery,
  ResolveCarpoolReportInput,
  UpdateRequestStatusInput,
  UpdateRideInput,
} from './carpool.validation.js';

export const POPULAR_PLACES = [
  'College Campus Main Gate',
  'Railway Station',
  'Central Bus Stand',
  'City Centre',
  'Airport Terminal',
  'Tech Park',
  'Hostel Block A',
  'Hostel Block B',
] as const;

export function getCancelCutoffHours(): number {
  const raw = Number(process.env.CARPOOL_CANCEL_CUTOFF_HOURS ?? 1);
  return Number.isFinite(raw) && raw >= 0 ? raw : 1;
}

export function canCancelBeforeCutoff(departureTime: Date, now = new Date()): boolean {
  const cutoffMs = getCancelCutoffHours() * 60 * 60 * 1000;
  return departureTime.getTime() - now.getTime() >= cutoffMs;
}

const publicUserSelect = {
  id: true,
  name: true,
  avatarUrl: true,
  role: true,
  department: { select: { id: true, code: true, name: true } },
} satisfies Prisma.UserSelect;

const acceptedContactSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  avatarUrl: true,
  role: true,
  department: { select: { id: true, code: true, name: true } },
} satisfies Prisma.UserSelect;

async function getBlockedUserIds(userId: string): Promise<Set<string>> {
  const blocks = await prisma.carpoolBlock.findMany({
    where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
    select: { blockerId: true, blockedId: true },
  });
  const set = new Set<string>();
  for (const b of blocks) {
    if (b.blockerId !== userId) set.add(b.blockerId);
    if (b.blockedId !== userId) set.add(b.blockedId);
  }
  return set;
}

async function getUserRatingStatsMap(
  userIds: string[],
): Promise<Map<string, { average: number | null; count: number }>> {
  const map = new Map<string, { average: number | null; count: number }>();
  if (userIds.length === 0) return map;

  const grouped = await prisma.carpoolRating.groupBy({
    by: ['rateeId'],
    where: { rateeId: { in: userIds } },
    _avg: { rating: true },
    _count: { rating: true },
  });
  for (const row of grouped) {
    map.set(row.rateeId, {
      average: row._avg.rating !== null ? Math.round(row._avg.rating * 10) / 10 : null,
      count: row._count.rating,
    });
  }
  return map;
}

export function getMeta() {
  return {
    popularPlaces: [...POPULAR_PLACES],
    vehicleTypes: Object.values(CarpoolVehicleType),
    rideStatuses: Object.values(CarpoolRideStatus),
    requestStatuses: Object.values(CarpoolRequestStatus),
    cancelCutoffHours: getCancelCutoffHours(),
    weekdays: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
  };
}

export async function listRides(actor: AuthUser, query: ListRidesQuery) {
  const blockedIds = await getBlockedUserIds(actor.id);
  const where: Prisma.CarpoolRideWhereInput = {};

  if (blockedIds.size > 0) {
    where.driverId = { notIn: Array.from(blockedIds) };
  }

  if (!query.includePast) {
    where.status = { in: [CarpoolRideStatus.OPEN, CarpoolRideStatus.FULL] };
    where.departureTime = { gte: new Date(Date.now() - 30 * 60 * 1000) };
  }

  if (query.from) {
    where.fromLocation = { contains: query.from, mode: 'insensitive' };
  }
  if (query.to) {
    where.toLocation = { contains: query.to, mode: 'insensitive' };
  }
  if (query.isFree === true) {
    where.isFree = true;
  } else if (query.isFree === false) {
    where.isFree = false;
  }
  if (query.maxPrice !== undefined) {
    where.costPerSeat = { lte: query.maxPrice };
  }
  if (query.womenOnly === true) {
    where.womenOnly = true;
  }

  if (query.date) {
    const start = new Date(`${query.date}T00:00:00.000Z`);
    const end = new Date(`${query.date}T23:59:59.999Z`);
    if (!Number.isNaN(start.getTime())) {
      where.departureTime = { gte: start, lte: end };
    }
  }

  const allRides = await prisma.carpoolRide.findMany({
    where,
    include: {
      driver: { select: publicUserSelect },
      requests: {
        where: { riderId: actor.id },
        take: 1,
      },
      _count: { select: { requests: { where: { status: CarpoolRequestStatus.ACCEPTED } } } },
    },
    orderBy: { departureTime: 'asc' },
  });

  // Optional time-of-day window filter (HH:MM in local/ISO hours)
  const filtered = allRides.filter((ride) => {
    if (!query.timeFrom && !query.timeTo) return true;
    const hh = String(ride.departureTime.getHours()).padStart(2, '0');
    const mm = String(ride.departureTime.getMinutes()).padStart(2, '0');
    const current = `${hh}:${mm}`;
    if (query.timeFrom && current < query.timeFrom) return false;
    if (query.timeTo && current > query.timeTo) return false;
    return true;
  });

  const total = filtered.length;
  const startIdx = (query.page - 1) * query.limit;
  const paged = filtered.slice(startIdx, startIdx + query.limit);
  const driverIds = Array.from(new Set(paged.map((r) => r.driverId)));
  const ratingMap = await getUserRatingStatsMap(driverIds);

  return {
    items: paged.map((ride) => {
      const stats = ratingMap.get(ride.driverId) ?? { average: null, count: 0 };
      const myRequest = ride.requests[0] ?? null;
      return {
        ...ride,
        requests: undefined,
        myRequest,
        driver: {
          ...ride.driver,
          ratingAverage: stats.average,
          ratingCount: stats.count,
        },
      };
    }),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getRideById(actor: AuthUser, id: string) {
  const ride = await prisma.carpoolRide.findUnique({
    where: { id },
    include: {
      driver: { select: acceptedContactSelect },
      requests: {
        include: {
          rider: { select: acceptedContactSelect },
        },
        orderBy: { createdAt: 'desc' },
      },
      ratings: true,
    },
  });

  if (!ride) {
    throw new AppError('Ride not found', 404, 'RIDE_NOT_FOUND');
  }

  const isDriver = ride.driverId === actor.id;
  const isAdmin = actor.role === 'ADMIN';
  const myRequest = ride.requests.find((r) => r.riderId === actor.id) ?? null;
  const hasAcceptedRequest = myRequest?.status === CarpoolRequestStatus.ACCEPTED;

  const ratingUserIds = Array.from(
    new Set([ride.driverId, ...ride.requests.map((r) => r.riderId)]),
  );
  const ratingMap = await getUserRatingStatsMap(ratingUserIds);
  const driverStats = ratingMap.get(ride.driverId) ?? { average: null, count: 0 };

  const safeDriver =
    isDriver || isAdmin || hasAcceptedRequest
      ? { ...ride.driver, ratingAverage: driverStats.average, ratingCount: driverStats.count }
      : {
          id: ride.driver.id,
          name: ride.driver.name,
          avatarUrl: ride.driver.avatarUrl,
          role: ride.driver.role,
          department: ride.driver.department,
          ratingAverage: driverStats.average,
          ratingCount: driverStats.count,
        };

  const visibleRequests =
    isDriver || isAdmin
      ? ride.requests.map((req) => {
          const stats = ratingMap.get(req.riderId) ?? { average: null, count: 0 };
          const revealContact = req.status === CarpoolRequestStatus.ACCEPTED || isAdmin;
          return {
            ...req,
            rider: revealContact
              ? { ...req.rider, ratingAverage: stats.average, ratingCount: stats.count }
              : {
                  id: req.rider.id,
                  name: req.rider.name,
                  avatarUrl: req.rider.avatarUrl,
                  role: req.rider.role,
                  department: req.rider.department,
                  ratingAverage: stats.average,
                  ratingCount: stats.count,
                },
          };
        })
      : [];

  return {
    ...ride,
    driver: safeDriver,
    myRequest,
    requests: visibleRequests,
    ratingsGivenByMe: ride.ratings.filter((r) => r.raterId === actor.id),
  };
}

export async function createRide(actor: AuthUser, input: CreateRideInput) {
  const departureTime = new Date(input.departureTime);
  if (departureTime.getTime() < Date.now() - 5 * 60 * 1000) {
    throw new AppError('Departure time must be in the future.', 400, 'INVALID_DEPARTURE_TIME');
  }

  const isFree = Boolean(input.isFree);
  const costPerSeat = isFree ? 0 : Number(input.costPerSeat);
  const recurringUntil = input.recurringUntil ? new Date(input.recurringUntil) : null;

  const created = await prisma.carpoolRide.create({
    data: {
      driverId: actor.id,
      fromLocation: input.fromLocation,
      toLocation: input.toLocation,
      departureTime,
      totalSeats: input.totalSeats,
      availableSeats: input.totalSeats,
      isFree,
      costPerSeat,
      vehicleType: input.vehicleType,
      notes: input.notes ?? null,
      womenOnly: Boolean(input.womenOnly),
      isRecurring: Boolean(input.isRecurring),
      recurringDays: input.isRecurring ? input.recurringDays : [],
      recurringUntil:
        input.isRecurring && recurringUntil && !Number.isNaN(recurringUntil.getTime())
          ? recurringUntil
          : null,
      status: CarpoolRideStatus.OPEN,
    },
    include: { driver: { select: publicUserSelect } },
  });

  return created;
}

export async function updateRide(actor: AuthUser, rideId: string, input: UpdateRideInput) {
  const existing = await prisma.carpoolRide.findUnique({
    where: { id: rideId },
    include: {
      requests: {
        where: { status: { in: [CarpoolRequestStatus.PENDING, CarpoolRequestStatus.ACCEPTED] } },
      },
    },
  });

  if (!existing) {
    throw new AppError('Ride not found', 404, 'RIDE_NOT_FOUND');
  }
  if (existing.driverId !== actor.id && actor.role !== 'ADMIN') {
    throw new AppError('Only the driver or an admin can update this ride.', 403, 'FORBIDDEN');
  }

  if (input.status === CarpoolRideStatus.CANCELLED) {
    if (
      existing.status === CarpoolRideStatus.COMPLETED ||
      existing.status === CarpoolRideStatus.CANCELLED
    ) {
      throw new AppError('This ride cannot be cancelled.', 400, 'INVALID_STATUS_TRANSITION');
    }
    if (actor.role !== 'ADMIN' && !canCancelBeforeCutoff(existing.departureTime)) {
      throw new AppError(
        `Rides can only be cancelled at least ${getCancelCutoffHours()} hour(s) before departure.`,
        400,
        'CUTOFF_PASSED',
      );
    }
  }

  if (input.status === CarpoolRideStatus.COMPLETED) {
    if (existing.status === CarpoolRideStatus.CANCELLED) {
      throw new AppError(
        'Cancelled rides cannot be marked completed.',
        400,
        'INVALID_STATUS_TRANSITION',
      );
    }
  }

  const nextIsFree = input.isFree !== undefined ? input.isFree : existing.isFree;
  const nextCost = nextIsFree ? 0 : (input.costPerSeat ?? existing.costPerSeat);
  const nextDeparture = input.departureTime
    ? new Date(input.departureTime)
    : existing.departureTime;

  const updated = await prisma.carpoolRide.update({
    where: { id: rideId },
    data: {
      ...(input.fromLocation !== undefined ? { fromLocation: input.fromLocation } : {}),
      ...(input.toLocation !== undefined ? { toLocation: input.toLocation } : {}),
      departureTime: nextDeparture,
      isFree: nextIsFree,
      costPerSeat: nextCost,
      ...(input.vehicleType !== undefined ? { vehicleType: input.vehicleType } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      ...(input.womenOnly !== undefined ? { womenOnly: input.womenOnly } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.status === CarpoolRideStatus.CANCELLED ? { cancelledAt: new Date() } : {}),
      ...(input.status === CarpoolRideStatus.COMPLETED ? { completedAt: new Date() } : {}),
    },
    include: { driver: { select: publicUserSelect } },
  });

  if (
    input.status === CarpoolRideStatus.CANCELLED ||
    input.status === CarpoolRideStatus.COMPLETED
  ) {
    const affectedRiders = Array.from(new Set(existing.requests.map((r) => r.riderId)));
    if (affectedRiders.length > 0) {
      if (input.status === CarpoolRideStatus.CANCELLED) {
        await prisma.carpoolRequest.updateMany({
          where: {
            rideId,
            status: { in: [CarpoolRequestStatus.PENDING, CarpoolRequestStatus.ACCEPTED] },
          },
          data: { status: CarpoolRequestStatus.CANCELLED, cancelledAt: new Date() },
        });
      }
      for (const riderId of affectedRiders) {
        emitUserNotification(riderId, 'carpool:ride:updated', {
          rideId,
          status: input.status,
          route: `${existing.fromLocation} → ${existing.toLocation}`,
        });
      }
      await notify(affectedRiders, {
        type: 'CARPOOL',
        title:
          input.status === CarpoolRideStatus.CANCELLED
            ? 'Ride Cancelled'
            : 'Ride Completed — Rate Your Driver',
        body:
          input.status === CarpoolRideStatus.CANCELLED
            ? `The ride ${existing.fromLocation} → ${existing.toLocation} was cancelled by the driver.`
            : `The ride ${existing.fromLocation} → ${existing.toLocation} is complete. Please leave a rating!`,
        link: '/carpool',
        metadata: { rideId },
      }).catch(() => {});
    }
  }

  return updated;
}

export async function requestSeats(actor: AuthUser, rideId: string, input: CreateRequestInput) {
  const ride = await prisma.carpoolRide.findUnique({
    where: { id: rideId },
    select: {
      id: true,
      driverId: true,
      fromLocation: true,
      toLocation: true,
      status: true,
      availableSeats: true,
      departureTime: true,
    },
  });

  if (!ride) {
    throw new AppError('Ride not found', 404, 'RIDE_NOT_FOUND');
  }
  if (ride.driverId === actor.id) {
    throw new AppError('You cannot request seats on your own ride.', 400, 'SELF_REQUEST');
  }
  const blockedIds = await getBlockedUserIds(actor.id);
  if (blockedIds.has(ride.driverId)) {
    throw new AppError('You cannot request a ride with this user.', 403, 'USER_BLOCKED');
  }
  if (ride.status !== CarpoolRideStatus.OPEN) {
    throw new AppError('This ride is not currently open for requests.', 409, 'RIDE_NOT_OPEN');
  }
  if (input.seatsRequested > ride.availableSeats) {
    throw new AppError(
      `Only ${ride.availableSeats} seat(s) available on this ride.`,
      409,
      'NOT_ENOUGH_SEATS',
    );
  }

  const existing = await prisma.carpoolRequest.findUnique({
    where: { rideId_riderId: { rideId, riderId: actor.id } },
  });
  if (
    existing &&
    (existing.status === CarpoolRequestStatus.PENDING ||
      existing.status === CarpoolRequestStatus.ACCEPTED)
  ) {
    throw new AppError(
      'You already have an active request for this ride.',
      409,
      'DUPLICATE_REQUEST',
    );
  }

  const created = await prisma.carpoolRequest.upsert({
    where: { rideId_riderId: { rideId, riderId: actor.id } },
    update: {
      seatsRequested: input.seatsRequested,
      message: input.message ?? null,
      status: CarpoolRequestStatus.PENDING,
      respondedAt: null,
      cancelledAt: null,
    },
    create: {
      rideId,
      riderId: actor.id,
      seatsRequested: input.seatsRequested,
      message: input.message ?? null,
      status: CarpoolRequestStatus.PENDING,
    },
    include: { rider: { select: publicUserSelect } },
  });

  const payload = {
    rideId: ride.id,
    requestId: created.id,
    riderName: created.rider.name,
    seatsRequested: created.seatsRequested,
    route: `${ride.fromLocation} → ${ride.toLocation}`,
  };
  emitUserNotification(ride.driverId, 'carpool:request:created', payload);
  await notify(ride.driverId, {
    type: 'CARPOOL',
    title: 'New Seat Request',
    body: `${created.rider.name} requested ${created.seatsRequested} seat(s) for ${payload.route}.`,
    link: '/carpool',
    metadata: payload,
  }).catch(() => {});

  return created;
}

export async function updateRequestStatus(
  actor: AuthUser,
  rideId: string,
  requestId: string,
  input: UpdateRequestStatusInput,
) {
  const result = await prisma.$transaction(async (tx) => {
    const ride = await tx.carpoolRide.findUnique({ where: { id: rideId } });
    if (!ride) {
      throw new AppError('Ride not found', 404, 'RIDE_NOT_FOUND');
    }

    const request = await tx.carpoolRequest.findFirst({
      where: { id: requestId, rideId },
      include: { rider: { select: acceptedContactSelect } },
    });
    if (!request) {
      throw new AppError('Ride request not found', 404, 'REQUEST_NOT_FOUND');
    }

    const isDriver = ride.driverId === actor.id;
    const isRider = request.riderId === actor.id;
    const isAdmin = actor.role === 'ADMIN';

    if (
      input.status === CarpoolRequestStatus.ACCEPTED ||
      input.status === CarpoolRequestStatus.REJECTED
    ) {
      if (!isDriver && !isAdmin) {
        throw new AppError('Only the ride driver can accept or reject requests.', 403, 'FORBIDDEN');
      }
      if (request.status !== CarpoolRequestStatus.PENDING) {
        throw new AppError(
          `Cannot change a ${request.status.toLowerCase()} request to ${input.status.toLowerCase()}.`,
          409,
          'INVALID_STATUS_TRANSITION',
        );
      }

      if (input.status === CarpoolRequestStatus.ACCEPTED) {
        // Atomic seat decrement prevents concurrent overbooking
        const decremented = await tx.carpoolRide.updateMany({
          where: {
            id: rideId,
            status: CarpoolRideStatus.OPEN,
            availableSeats: { gte: request.seatsRequested },
          },
          data: {
            availableSeats: { decrement: request.seatsRequested },
          },
        });
        if (decremented.count === 0) {
          throw new AppError(
            'Not enough seats available on this ride (overbooking prevented).',
            409,
            'OVERBOOKING_PREVENTED',
          );
        }

        const updatedRide = await tx.carpoolRide.findUnique({
          where: { id: rideId },
          select: { availableSeats: true },
        });
        if (updatedRide && updatedRide.availableSeats === 0) {
          await tx.carpoolRide.update({
            where: { id: rideId },
            data: { status: CarpoolRideStatus.FULL },
          });
        }
      }

      const updatedReq = await tx.carpoolRequest.update({
        where: { id: requestId },
        data: { status: input.status, respondedAt: new Date() },
        include: { rider: { select: acceptedContactSelect } },
      });

      return { updatedReq, ride, notifyUserId: request.riderId, freedSeats: false };
    }

    // Cancellation flow (rider or driver or admin)
    if (!isRider && !isDriver && !isAdmin) {
      throw new AppError(
        'Only the rider, driver, or admin can cancel this request.',
        403,
        'FORBIDDEN',
      );
    }
    if (
      request.status !== CarpoolRequestStatus.PENDING &&
      request.status !== CarpoolRequestStatus.ACCEPTED
    ) {
      throw new AppError('This request cannot be cancelled.', 409, 'INVALID_STATUS_TRANSITION');
    }
    if (!isAdmin && !canCancelBeforeCutoff(ride.departureTime)) {
      throw new AppError(
        `Requests can only be cancelled at least ${getCancelCutoffHours()} hour(s) before departure.`,
        400,
        'CUTOFF_PASSED',
      );
    }

    const wasAccepted = request.status === CarpoolRequestStatus.ACCEPTED;
    if (wasAccepted) {
      const nextSeats = Math.min(ride.totalSeats, ride.availableSeats + request.seatsRequested);
      await tx.carpoolRide.update({
        where: { id: rideId },
        data: {
          availableSeats: nextSeats,
          ...(ride.status === CarpoolRideStatus.FULL ? { status: CarpoolRideStatus.OPEN } : {}),
        },
      });
    }

    const updatedReq = await tx.carpoolRequest.update({
      where: { id: requestId },
      data: { status: CarpoolRequestStatus.CANCELLED, cancelledAt: new Date() },
      include: { rider: { select: acceptedContactSelect } },
    });

    const notifyUserId = isRider ? ride.driverId : request.riderId;
    return { updatedReq, ride, notifyUserId, freedSeats: wasAccepted };
  });

  // Open direct chat conversation automatically on acceptance
  let finalRequest = result.updatedReq;
  if (input.status === CarpoolRequestStatus.ACCEPTED && !finalRequest.conversationId) {
    try {
      const conv = await createOrGetDirectConversation(result.ride.driverId, finalRequest.riderId);
      finalRequest = await prisma.carpoolRequest.update({
        where: { id: finalRequest.id },
        data: { conversationId: conv.id },
        include: { rider: { select: acceptedContactSelect } },
      });
    } catch {
      // Non-fatal fallback
    }
  }

  const route = `${result.ride.fromLocation} → ${result.ride.toLocation}`;
  const eventPayload = {
    rideId,
    requestId: finalRequest.id,
    status: finalRequest.status,
    route,
    freedSeats: result.freedSeats,
  };
  emitUserNotification(result.notifyUserId, 'carpool:request:updated', eventPayload);
  await notify(result.notifyUserId, {
    type: 'CARPOOL',
    title: `Carpool Request ${finalRequest.status}`,
    body:
      finalRequest.status === CarpoolRequestStatus.ACCEPTED
        ? `Your seat request for ${route} was accepted! Contact details & chat are now available.`
        : `Request status updated to ${finalRequest.status.toLowerCase()} for ${route}.`,
    link: '/carpool',
    metadata: eventPayload,
  }).catch(() => {});

  return finalRequest;
}

export async function getMyRides(actor: AuthUser) {
  const [offered, requested] = await Promise.all([
    prisma.carpoolRide.findMany({
      where: { driverId: actor.id },
      include: {
        driver: { select: publicUserSelect },
        requests: {
          include: { rider: { select: acceptedContactSelect } },
          orderBy: { createdAt: 'desc' },
        },
        ratings: { where: { raterId: actor.id } },
      },
      orderBy: { departureTime: 'desc' },
    }),
    prisma.carpoolRequest.findMany({
      where: { riderId: actor.id },
      include: {
        ride: {
          include: {
            driver: { select: acceptedContactSelect },
            ratings: { where: { raterId: actor.id } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  const activeOffered = offered.filter(
    (r) => r.status === CarpoolRideStatus.OPEN || r.status === CarpoolRideStatus.FULL,
  );
  const pastOffered = offered.filter(
    (r) => r.status === CarpoolRideStatus.COMPLETED || r.status === CarpoolRideStatus.CANCELLED,
  );

  const sanitizedRequested = requested.map((req) => ({
    ...req,
    ride: {
      ...req.ride,
      driver:
        req.status === CarpoolRequestStatus.ACCEPTED
          ? req.ride.driver
          : {
              id: req.ride.driver.id,
              name: req.ride.driver.name,
              avatarUrl: req.ride.driver.avatarUrl,
              role: req.ride.driver.role,
              department: req.ride.driver.department,
            },
    },
  }));

  const activeRequested = sanitizedRequested.filter(
    (req) =>
      (req.status === CarpoolRequestStatus.PENDING ||
        req.status === CarpoolRequestStatus.ACCEPTED) &&
      (req.ride.status === CarpoolRideStatus.OPEN || req.ride.status === CarpoolRideStatus.FULL),
  );
  const pastRequested = sanitizedRequested.filter((req) => !activeRequested.includes(req));

  return {
    offered: activeOffered,
    requested: activeRequested,
    history: {
      offered: pastOffered,
      requested: pastRequested,
    },
  };
}

export async function rateParticipant(
  actor: AuthUser,
  rideId: string,
  input: CreateCarpoolRatingInput,
) {
  const ride = await prisma.carpoolRide.findUnique({
    where: { id: rideId },
    include: {
      requests: { where: { status: CarpoolRequestStatus.ACCEPTED }, select: { riderId: true } },
    },
  });

  if (!ride) {
    throw new AppError('Ride not found', 404, 'RIDE_NOT_FOUND');
  }
  if (ride.status !== CarpoolRideStatus.COMPLETED) {
    throw new AppError(
      'Ratings can only be submitted after a ride is completed.',
      400,
      'RIDE_NOT_COMPLETED',
    );
  }
  if (input.rateeId === actor.id) {
    throw new AppError('You cannot rate yourself.', 400, 'SELF_RATING');
  }

  const acceptedRiderIds = new Set(ride.requests.map((r) => r.riderId));
  const actorIsDriver = ride.driverId === actor.id;
  const actorIsAcceptedRider = acceptedRiderIds.has(actor.id);

  if (actorIsDriver && !acceptedRiderIds.has(input.rateeId)) {
    throw new AppError('You can only rate accepted riders from this ride.', 403, 'FORBIDDEN');
  }
  if (!actorIsDriver && (!actorIsAcceptedRider || input.rateeId !== ride.driverId)) {
    throw new AppError(
      'Only participants of this completed ride can rate each other.',
      403,
      'FORBIDDEN',
    );
  }

  const existing = await prisma.carpoolRating.findUnique({
    where: {
      rideId_raterId_rateeId: {
        rideId,
        raterId: actor.id,
        rateeId: input.rateeId,
      },
    },
  });
  if (existing) {
    throw new AppError('You have already rated this user for this ride.', 409, 'ALREADY_RATED');
  }

  return prisma.carpoolRating.create({
    data: {
      rideId,
      raterId: actor.id,
      rateeId: input.rateeId,
      rating: input.rating,
      review: input.review ?? null,
    },
  });
}

export async function createReport(actor: AuthUser, input: CreateCarpoolReportInput) {
  if (input.reportedUserId === actor.id) {
    throw new AppError('You cannot report yourself.', 400, 'INVALID_REPORT');
  }
  return prisma.carpoolReport.create({
    data: {
      reporterId: actor.id,
      rideId: input.rideId ?? null,
      reportedUserId: input.reportedUserId,
      reason: input.reason,
    },
  });
}

export async function listReports(actor: AuthUser) {
  if (actor.role !== 'ADMIN') {
    throw new AppError('Only admins can view carpool reports.', 403, 'FORBIDDEN');
  }
  return prisma.carpoolReport.findMany({
    include: {
      reporter: { select: publicUserSelect },
      reportedUser: { select: publicUserSelect },
      ride: { select: { id: true, fromLocation: true, toLocation: true, departureTime: true } },
    },
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
  });
}

export async function resolveReport(
  actor: AuthUser,
  reportId: string,
  input: ResolveCarpoolReportInput,
) {
  if (actor.role !== 'ADMIN') {
    throw new AppError('Only admins can resolve reports.', 403, 'FORBIDDEN');
  }
  const existing = await prisma.carpoolReport.findUnique({ where: { id: reportId } });
  if (!existing) {
    throw new AppError('Report not found', 404, 'REPORT_NOT_FOUND');
  }
  return prisma.carpoolReport.update({
    where: { id: reportId },
    data: {
      status: input.status as CarpoolReportStatus,
      resolutionNote: input.resolutionNote ?? null,
      reviewedById: actor.id,
      reviewedAt: new Date(),
    },
  });
}

export async function listBlocks(actor: AuthUser) {
  return prisma.carpoolBlock.findMany({
    where: { blockerId: actor.id },
    include: { blocked: { select: publicUserSelect } },
    orderBy: { createdAt: 'desc' },
  });
}

export async function blockUser(actor: AuthUser, input: CreateBlockInput) {
  if (input.userId === actor.id) {
    throw new AppError('You cannot block yourself.', 400, 'INVALID_BLOCK');
  }
  return prisma.carpoolBlock.upsert({
    where: { blockerId_blockedId: { blockerId: actor.id, blockedId: input.userId } },
    update: { reason: input.reason ?? null },
    create: { blockerId: actor.id, blockedId: input.userId, reason: input.reason ?? null },
    include: { blocked: { select: publicUserSelect } },
  });
}

export async function unblockUser(actor: AuthUser, blockedId: string) {
  await prisma.carpoolBlock.deleteMany({
    where: { blockerId: actor.id, blockedId },
  });
  return { userId: blockedId, blocked: false };
}
