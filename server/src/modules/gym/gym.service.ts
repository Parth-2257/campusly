import { GymMembershipStatus, GymSlotBookingStatus, Role } from '@prisma/client';
import { prisma } from '../../config/db.js';
import { emitGymOccupancyUpdate } from '../../config/socket.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import { notify } from '../notifications/notifications.service.js';
import type {
  CreateGymPlanInput,
  CreateSlotConfigInput,
  CreateWorkoutLogInput,
  CreateWorkoutPlanInput,
  RequestMembershipInput,
  ReviewMembershipInput,
  UpdateGymPlanInput,
} from './gym.validation.js';

function toUtcDateStart(dateStr?: string): Date {
  if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return new Date(`${dateStr}T00:00:00.000Z`);
  }
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function isStaff(role: Role): boolean {
  return role === Role.ADMIN || role === Role.SPORTS_STAFF;
}

// =============================================================================
// Plans & Memberships
// =============================================================================

export async function listPlans(authUser: AuthUser) {
  return prisma.gymPlan.findMany({
    where: isStaff(authUser.role) ? undefined : { isActive: true },
    orderBy: [{ pricePaise: 'asc' }],
  });
}

export async function createPlan(authUser: AuthUser, input: CreateGymPlanInput) {
  return prisma.gymPlan.create({
    data: {
      name: input.name,
      description: input.description ?? null,
      durationDays: input.durationDays,
      pricePaise: input.pricePaise,
      features: input.features,
      isActive: input.isActive ?? true,
      createdById: authUser.id,
    },
  });
}

export async function updatePlan(id: string, input: UpdateGymPlanInput) {
  const existing = await prisma.gymPlan.findUnique({ where: { id } });
  if (!existing) throw new AppError('Gym plan not found', 404, 'PLAN_NOT_FOUND');
  return prisma.gymPlan.update({ where: { id }, data: input });
}

export async function requestMembership(authUser: AuthUser, input: RequestMembershipInput) {
  const plan = await prisma.gymPlan.findUnique({ where: { id: input.planId } });
  if (!plan || !plan.isActive) {
    throw new AppError('Selected gym plan is not available.', 404, 'PLAN_NOT_FOUND');
  }

  const startDate = toUtcDateStart(input.startDate);
  const endDate = new Date(startDate.getTime() + plan.durationDays * 24 * 60 * 60 * 1000);

  const existing = await prisma.gymMembership.findFirst({
    where: {
      userId: authUser.id,
      status: { in: [GymMembershipStatus.PENDING, GymMembershipStatus.ACTIVE] },
      endDate: { gte: new Date() },
    },
  });
  if (existing) {
    throw new AppError(
      'You already have a pending or active gym membership.',
      409,
      'MEMBERSHIP_EXISTS',
    );
  }

  return prisma.gymMembership.create({
    data: {
      userId: authUser.id,
      planId: plan.id,
      startDate,
      endDate,
      status: GymMembershipStatus.PENDING,
      feeReferenceId: input.feeReferenceId ?? null,
    },
    include: {
      plan: true,
    },
  });
}

export async function getMyMembership(authUser: AuthUser) {
  const memberships = await prisma.gymMembership.findMany({
    where: { userId: authUser.id },
    include: { plan: true },
    orderBy: { createdAt: 'desc' },
  });

  const active =
    memberships.find(
      (m) => m.status === GymMembershipStatus.ACTIVE && m.endDate.getTime() >= Date.now(),
    ) ?? null;

  return { active, history: memberships };
}

export async function listAllMemberships(status?: GymMembershipStatus) {
  return prisma.gymMembership.findMany({
    where: status ? { status } : undefined,
    include: {
      plan: true,
      user: { select: { id: true, name: true, email: true, rollNumber: true } },
    },
    orderBy: [{ createdAt: 'desc' }],
  });
}

export async function reviewMembership(
  staff: AuthUser,
  membershipId: string,
  input: ReviewMembershipInput,
) {
  const existing = await prisma.gymMembership.findUnique({
    where: { id: membershipId },
    include: { plan: true },
  });
  if (!existing) throw new AppError('Membership request not found', 404, 'MEMBERSHIP_NOT_FOUND');

  const updated = await prisma.gymMembership.update({
    where: { id: membershipId },
    data: {
      status: input.status,
      rejectionReason:
        input.status === GymMembershipStatus.REJECTED ? (input.rejectionReason ?? null) : null,
      feeReferenceId: input.feeReferenceId ?? existing.feeReferenceId,
      approvedById: staff.id,
      approvedAt: new Date(),
    },
    include: {
      plan: true,
      user: { select: { id: true, name: true, email: true } },
    },
  });

  void notify(existing.userId, {
    type: 'SPORTS',
    title:
      input.status === GymMembershipStatus.ACTIVE
        ? 'Gym membership approved!'
        : 'Gym membership request update',
    body:
      input.status === GymMembershipStatus.ACTIVE
        ? `Your ${existing.plan.name} membership is active until ${existing.endDate.toISOString().slice(0, 10)}.`
        : `Your ${existing.plan.name} request was rejected${input.rejectionReason ? `: ${input.rejectionReason}` : '.'}`,
    link: '/gym',
  }).catch(() => {});

  return updated;
}

// =============================================================================
// Gym Slots & Live Occupancy
// =============================================================================

export async function getLiveOccupancy() {
  const today = toUtcDateStart();
  const [checkedInCount, activeSlots] = await Promise.all([
    prisma.gymSlotBooking.count({
      where: {
        bookingDate: today,
        status: GymSlotBookingStatus.CHECKED_IN,
      },
    }),
    prisma.gymSlotConfig.findMany({
      where: { isActive: true },
      select: { capacity: true },
    }),
  ]);
  const maxCapacity = activeSlots.length > 0 ? Math.max(...activeSlots.map((s) => s.capacity)) : 30;
  const percent = Math.min(100, Math.round((checkedInCount / maxCapacity) * 100));
  const level = percent >= 85 ? 'CROWDED' : percent >= 50 ? 'MODERATE' : 'QUIET';
  return {
    currentCount: checkedInCount,
    maxCapacity,
    percent,
    level,
    updatedAt: new Date().toISOString(),
  };
}

export async function createSlotConfig(input: CreateSlotConfigInput) {
  return prisma.gymSlotConfig.create({
    data: {
      name: input.name,
      startTime: input.startTime,
      endTime: input.endTime,
      capacity: input.capacity,
      isActive: input.isActive ?? true,
    },
  });
}

export async function listSlotsWithAvailability(dateStr?: string) {
  const bookingDate = toUtcDateStart(dateStr);
  const resolvedDate = bookingDate.toISOString().slice(0, 10);

  const [slots, bookings, occupancy] = await Promise.all([
    prisma.gymSlotConfig.findMany({
      where: { isActive: true },
      orderBy: { startTime: 'asc' },
    }),
    prisma.gymSlotBooking.findMany({
      where: {
        bookingDate,
        status: { in: [GymSlotBookingStatus.BOOKED, GymSlotBookingStatus.CHECKED_IN] },
      },
      select: { slotConfigId: true, status: true },
    }),
    getLiveOccupancy(),
  ]);

  const countMap = new Map<string, { booked: number; checkedIn: number }>();
  for (const b of bookings) {
    const entry = countMap.get(b.slotConfigId) ?? { booked: 0, checkedIn: 0 };
    entry.booked += 1;
    if (b.status === GymSlotBookingStatus.CHECKED_IN) entry.checkedIn += 1;
    countMap.set(b.slotConfigId, entry);
  }

  return {
    date: resolvedDate,
    occupancy,
    slots: slots.map((s) => {
      const counts = countMap.get(s.id) ?? { booked: 0, checkedIn: 0 };
      const available = Math.max(0, s.capacity - counts.booked);
      return {
        ...s,
        bookedCount: counts.booked,
        checkedInCount: counts.checkedIn,
        availableSpots: available,
        isFull: available <= 0,
      };
    }),
  };
}

export async function bookGymSlot(authUser: AuthUser, slotConfigId: string, dateStr: string) {
  const bookingDate = toUtcDateStart(dateStr);

  return prisma.$transaction(async (tx) => {
    const activeMembership = await tx.gymMembership.findFirst({
      where: {
        userId: authUser.id,
        status: GymMembershipStatus.ACTIVE,
        endDate: { gte: bookingDate },
      },
    });
    if (!activeMembership && !isStaff(authUser.role)) {
      throw new AppError(
        'An active gym membership is required to book a slot.',
        403,
        'MEMBERSHIP_REQUIRED',
      );
    }

    const slot = await tx.gymSlotConfig.findUnique({ where: { id: slotConfigId } });
    if (!slot || !slot.isActive) {
      throw new AppError('Gym slot not found or inactive.', 404, 'SLOT_NOT_FOUND');
    }

    const existingUserBooking = await tx.gymSlotBooking.findUnique({
      where: {
        slotConfigId_userId_bookingDate: {
          slotConfigId,
          userId: authUser.id,
          bookingDate,
        },
      },
    });
    if (existingUserBooking && existingUserBooking.status !== GymSlotBookingStatus.CANCELLED) {
      throw new AppError('You have already booked this gym slot.', 409, 'DOUBLE_BOOKING');
    }

    const usedCount = await tx.gymSlotBooking.count({
      where: {
        slotConfigId,
        bookingDate,
        status: { in: [GymSlotBookingStatus.BOOKED, GymSlotBookingStatus.CHECKED_IN] },
      },
    });
    if (usedCount >= slot.capacity) {
      throw new AppError('This gym slot is already at full capacity.', 409, 'SLOT_FULL');
    }

    if (existingUserBooking && existingUserBooking.status === GymSlotBookingStatus.CANCELLED) {
      return tx.gymSlotBooking.update({
        where: { id: existingUserBooking.id },
        data: { status: GymSlotBookingStatus.BOOKED },
        include: { slotConfig: true },
      });
    }

    return tx.gymSlotBooking.create({
      data: {
        slotConfigId,
        userId: authUser.id,
        bookingDate,
        status: GymSlotBookingStatus.BOOKED,
      },
      include: { slotConfig: true },
    });
  });
}

export async function listMyGymBookings(authUser: AuthUser) {
  return prisma.gymSlotBooking.findMany({
    where: { userId: authUser.id },
    include: { slotConfig: true },
    orderBy: [{ bookingDate: 'desc' }, { createdAt: 'desc' }],
  });
}

export async function listStaffGymBookings(dateStr?: string) {
  const bookingDate = toUtcDateStart(dateStr);
  return prisma.gymSlotBooking.findMany({
    where: { bookingDate },
    include: {
      slotConfig: true,
      user: { select: { id: true, name: true, email: true, rollNumber: true } },
    },
    orderBy: [{ slotConfig: { startTime: 'asc' } }, { createdAt: 'asc' }],
  });
}

export async function cancelGymBooking(authUser: AuthUser, bookingId: string) {
  const existing = await prisma.gymSlotBooking.findUnique({ where: { id: bookingId } });
  if (!existing) throw new AppError('Booking not found', 404, 'BOOKING_NOT_FOUND');
  if (existing.userId !== authUser.id && !isStaff(authUser.role)) {
    throw new AppError('Access denied', 403, 'FORBIDDEN');
  }
  if (existing.status !== GymSlotBookingStatus.BOOKED) {
    throw new AppError('Only BOOKED slots can be cancelled.', 400, 'INVALID_STATUS');
  }
  return prisma.gymSlotBooking.update({
    where: { id: bookingId },
    data: { status: GymSlotBookingStatus.CANCELLED },
  });
}

export async function checkInGymBooking(staff: AuthUser, bookingId: string) {
  const existing = await prisma.gymSlotBooking.findUnique({ where: { id: bookingId } });
  if (!existing) throw new AppError('Booking not found', 404, 'BOOKING_NOT_FOUND');
  if (existing.status !== GymSlotBookingStatus.BOOKED) {
    throw new AppError('Only BOOKED slots can check in.', 400, 'INVALID_STATUS');
  }

  const updated = await prisma.gymSlotBooking.update({
    where: { id: bookingId },
    data: {
      status: GymSlotBookingStatus.CHECKED_IN,
      checkedInAt: new Date(),
      checkedById: staff.id,
    },
    include: { slotConfig: true, user: { select: { id: true, name: true, email: true } } },
  });

  const occupancy = await getLiveOccupancy();
  emitGymOccupancyUpdate(occupancy);
  return { booking: updated, occupancy };
}

export async function checkOutGymBooking(staff: AuthUser, bookingId: string) {
  const existing = await prisma.gymSlotBooking.findUnique({ where: { id: bookingId } });
  if (!existing) throw new AppError('Booking not found', 404, 'BOOKING_NOT_FOUND');
  if (existing.status !== GymSlotBookingStatus.CHECKED_IN) {
    throw new AppError('Only CHECKED_IN members can check out.', 400, 'INVALID_STATUS');
  }

  const updated = await prisma.gymSlotBooking.update({
    where: { id: bookingId },
    data: {
      status: GymSlotBookingStatus.CHECKED_OUT,
      checkedOutAt: new Date(),
      checkedById: staff.id,
    },
    include: { slotConfig: true, user: { select: { id: true, name: true, email: true } } },
  });

  const occupancy = await getLiveOccupancy();
  emitGymOccupancyUpdate(occupancy);
  return { booking: updated, occupancy };
}

// =============================================================================
// Workout Plans & Logs
// =============================================================================

export async function listWorkoutPlans(authUser: AuthUser) {
  return prisma.workoutPlan.findMany({
    where: isStaff(authUser.role) ? undefined : { isPublished: true },
    include: { createdBy: { select: { id: true, name: true } } },
    orderBy: { createdAt: 'desc' },
  });
}

export async function createWorkoutPlan(authUser: AuthUser, input: CreateWorkoutPlanInput) {
  return prisma.workoutPlan.create({
    data: {
      title: input.title,
      description: input.description ?? null,
      level: input.level,
      exercises: input.exercises,
      isPublished: input.isPublished ?? true,
      createdById: authUser.id,
    },
  });
}

export async function logWorkout(authUser: AuthUser, input: CreateWorkoutLogInput) {
  return prisma.workoutLog.create({
    data: {
      userId: authUser.id,
      planId: input.planId ?? null,
      workoutDate: input.workoutDate ? new Date(input.workoutDate) : new Date(),
      exercise: input.exercise,
      sets: input.sets,
      reps: input.reps,
      weightKg: input.weightKg ?? null,
      durationMinutes: input.durationMinutes ?? null,
      notes: input.notes ?? null,
    },
    include: { plan: { select: { id: true, title: true } } },
  });
}

export async function listWorkoutLogs(authUser: AuthUser, exercise?: string) {
  const logs = await prisma.workoutLog.findMany({
    where: {
      userId: authUser.id,
      ...(exercise ? { exercise: { contains: exercise, mode: 'insensitive' } } : {}),
    },
    include: { plan: { select: { id: true, title: true } } },
    orderBy: { workoutDate: 'desc' },
    take: 100,
  });

  // Simple progress series by date (total volume = sets * reps * weightKg)
  const dailyMap = new Map<
    string,
    { date: string; totalVolume: number; sessions: number; maxWeight: number }
  >();
  for (const log of [...logs].reverse()) {
    const key = log.workoutDate.toISOString().slice(0, 10);
    const entry = dailyMap.get(key) ?? { date: key, totalVolume: 0, sessions: 0, maxWeight: 0 };
    const weight = log.weightKg ?? 0;
    entry.totalVolume += log.sets * log.reps * (weight > 0 ? weight : 1);
    entry.sessions += 1;
    if (weight > entry.maxWeight) entry.maxWeight = weight;
    dailyMap.set(key, entry);
  }

  return {
    logs,
    progress: Array.from(dailyMap.values()),
  };
}
