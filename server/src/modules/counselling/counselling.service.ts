import {
  CounsellingBookingStatus,
  CounsellingMode,
  CounsellingTopic,
  DayOfWeek,
  Role,
  WellbeingMood,
} from '@prisma/client';
import { prisma } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';
import { notify } from '../notifications/notifications.service.js';
import type { AuthUser } from '../../types/express.js';
import type {
  CreateAvailabilityInput,
  CreateBookingInput,
  CreateResourceInput,
  ListSlotsQuery,
  RescheduleBookingInput,
  UpdateAvailabilityInput,
  UpdateBookingDetailsInput,
  UpdateResourceInput,
  UpsertSessionNoteInput,
  UpsertWellbeingCheckInInput,
} from './counselling.validation.js';

const JS_DAY_TO_ENUM: DayOfWeek[] = [
  DayOfWeek.SUNDAY,
  DayOfWeek.MONDAY,
  DayOfWeek.TUESDAY,
  DayOfWeek.WEDNESDAY,
  DayOfWeek.THURSDAY,
  DayOfWeek.FRIDAY,
  DayOfWeek.SATURDAY,
];

const MOOD_BY_SCORE: Record<number, WellbeingMood> = {
  1: WellbeingMood.VERY_LOW,
  2: WellbeingMood.LOW,
  3: WellbeingMood.NEUTRAL,
  4: WellbeingMood.GOOD,
  5: WellbeingMood.GREAT,
};

function getCutoffHours(): number {
  const parsed = Number.parseFloat(process.env.COUNSELLING_CUTOFF_HOURS || '2');
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 2;
}

function getReminderMinutes(): number {
  const parsed = Number.parseInt(process.env.COUNSELLING_REMINDER_MINUTES || '60', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 60;
}

export function getUrgentHelplines() {
  return [
    {
      label: process.env.COUNSELLING_HELPLINE_PRIMARY_LABEL || 'National Mental Health Helpline',
      phone: process.env.COUNSELLING_HELPLINE_PRIMARY || '14416',
      availability: '24/7 Free & Confidential',
    },
    {
      label: process.env.COUNSELLING_HELPLINE_CAMPUS_LABEL || 'Campus Counselling Desk',
      phone: process.env.COUNSELLING_HELPLINE_CAMPUS || '+91 00000 00000',
      availability: 'Mon–Sat, 9:00 AM – 6:00 PM',
    },
    {
      label: process.env.COUNSELLING_HELPLINE_EMERGENCY_LABEL || 'Campus Emergency / Security',
      phone: process.env.COUNSELLING_HELPLINE_EMERGENCY || '112',
      availability: '24/7 Immediate Assistance',
    },
  ];
}

function assertWithinCutoff(startTime: Date, actionLabel: string): void {
  const cutoffMs = getCutoffHours() * 60 * 60 * 1000;
  if (startTime.getTime() - Date.now() < cutoffMs) {
    throw new AppError(
      `Sessions can only be ${actionLabel} at least ${getCutoffHours()} hours before the start time.`,
      400,
      'CUTOFF_PASSED',
    );
  }
}

function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((v) => Number.parseInt(v, 10));
  return h * 60 + m;
}

function getWeekStartUtc(dateOrIso?: string): Date {
  const base = dateOrIso ? new Date(`${dateOrIso}T00:00:00.000Z`) : new Date();
  const utcDay = base.getUTCDay();
  const diffToMonday = utcDay === 0 ? -6 : 1 - utcDay;
  return new Date(
    Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + diffToMonday),
  );
}

// =============================================================================
// Counsellors & Weekly Availability
// =============================================================================

export async function listCounsellors() {
  return prisma.user.findMany({
    where: { role: Role.COUNSELLOR, isActive: true },
    select: {
      id: true,
      name: true,
      email: true,
      designation: true,
      bio: true,
      counsellingAvailabilities: {
        where: { isActive: true },
        orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
        select: {
          id: true,
          dayOfWeek: true,
          startTime: true,
          endTime: true,
          slotDurationMinutes: true,
          defaultMode: true,
          defaultRoom: true,
          defaultMeetingLink: true,
        },
      },
    },
    orderBy: { name: 'asc' },
  });
}

export async function listMyAvailability(authUser: AuthUser) {
  if (authUser.role !== Role.COUNSELLOR) {
    throw new AppError('Only counsellors can manage weekly availability.', 403, 'FORBIDDEN');
  }
  return prisma.counsellingAvailability.findMany({
    where: { counsellorId: authUser.id },
    orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
  });
}

export async function createAvailability(authUser: AuthUser, input: CreateAvailabilityInput) {
  if (authUser.role !== Role.COUNSELLOR) {
    throw new AppError('Only counsellors can define weekly availability.', 403, 'FORBIDDEN');
  }
  return prisma.counsellingAvailability.create({
    data: {
      counsellorId: authUser.id,
      dayOfWeek: input.dayOfWeek,
      startTime: input.startTime,
      endTime: input.endTime,
      slotDurationMinutes: input.slotDurationMinutes,
      defaultMode: input.defaultMode,
      defaultRoom: input.defaultRoom || null,
      defaultMeetingLink: input.defaultMeetingLink || null,
      isActive: input.isActive,
    },
  });
}

export async function updateAvailability(
  authUser: AuthUser,
  id: string,
  input: UpdateAvailabilityInput,
) {
  if (authUser.role !== Role.COUNSELLOR) {
    throw new AppError('Only counsellors can update weekly availability.', 403, 'FORBIDDEN');
  }
  const existing = await prisma.counsellingAvailability.findUnique({ where: { id } });
  if (!existing || existing.counsellorId !== authUser.id) {
    throw new AppError('Availability block not found', 404, 'AVAILABILITY_NOT_FOUND');
  }
  const nextStart = input.startTime ?? existing.startTime;
  const nextEnd = input.endTime ?? existing.endTime;
  if (nextEnd <= nextStart) {
    throw new AppError('End time must be after start time', 400, 'INVALID_TIME_RANGE');
  }

  return prisma.counsellingAvailability.update({
    where: { id },
    data: {
      ...(input.dayOfWeek !== undefined ? { dayOfWeek: input.dayOfWeek } : {}),
      ...(input.startTime !== undefined ? { startTime: input.startTime } : {}),
      ...(input.endTime !== undefined ? { endTime: input.endTime } : {}),
      ...(input.slotDurationMinutes !== undefined
        ? { slotDurationMinutes: input.slotDurationMinutes }
        : {}),
      ...(input.defaultMode !== undefined ? { defaultMode: input.defaultMode } : {}),
      ...(input.defaultRoom !== undefined ? { defaultRoom: input.defaultRoom } : {}),
      ...(input.defaultMeetingLink !== undefined
        ? { defaultMeetingLink: input.defaultMeetingLink || null }
        : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
  });
}

export async function deleteAvailability(authUser: AuthUser, id: string) {
  if (authUser.role !== Role.COUNSELLOR) {
    throw new AppError('Only counsellors can delete weekly availability.', 403, 'FORBIDDEN');
  }
  const existing = await prisma.counsellingAvailability.findUnique({ where: { id } });
  if (!existing || existing.counsellorId !== authUser.id) {
    throw new AppError('Availability block not found', 404, 'AVAILABILITY_NOT_FOUND');
  }
  await prisma.counsellingAvailability.delete({ where: { id } });
  return { id, deleted: true };
}

export async function listAvailableSlots(query: ListSlotsQuery) {
  const now = new Date();
  const minStart = new Date(now.getTime() + 30 * 60 * 1000);
  const horizon = new Date(now.getTime() + query.days * 24 * 60 * 60 * 1000);

  const availabilities = await prisma.counsellingAvailability.findMany({
    where: {
      isActive: true,
      ...(query.counsellorId ? { counsellorId: query.counsellorId } : {}),
      counsellor: { role: Role.COUNSELLOR, isActive: true },
    },
    include: {
      counsellor: {
        select: { id: true, name: true, designation: true },
      },
    },
    orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
  });

  if (availabilities.length === 0) return [];

  const counsellorIds = Array.from(new Set(availabilities.map((a) => a.counsellorId)));
  const existingBookings = await prisma.counsellingBooking.findMany({
    where: {
      counsellorId: { in: counsellorIds },
      status: { in: [CounsellingBookingStatus.BOOKED, CounsellingBookingStatus.COMPLETED] },
      startTime: { lt: horizon },
      endTime: { gt: now },
    },
    select: { counsellorId: true, startTime: true, endTime: true },
  });

  const slots: Array<{
    counsellorId: string;
    counsellorName: string;
    counsellorDesignation: string | null;
    startTime: string;
    endTime: string;
    durationMinutes: number;
    defaultMode: CounsellingMode;
    defaultRoom: string | null;
    defaultMeetingLink: string | null;
  }> = [];

  for (let dayOffset = 0; dayOffset < query.days; dayOffset += 1) {
    const dayDate = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + dayOffset),
    );
    const dayEnum = JS_DAY_TO_ENUM[dayDate.getUTCDay()];

    for (const av of availabilities) {
      if (av.dayOfWeek !== dayEnum) continue;

      const startMin = parseTimeToMinutes(av.startTime);
      const endMin = parseTimeToMinutes(av.endTime);

      for (
        let cursor = startMin;
        cursor + av.slotDurationMinutes <= endMin;
        cursor += av.slotDurationMinutes
      ) {
        const slotStart = new Date(dayDate.getTime() + cursor * 60 * 1000);
        const slotEnd = new Date(slotStart.getTime() + av.slotDurationMinutes * 60 * 1000);

        if (slotStart <= minStart) continue;

        const isBooked = existingBookings.some(
          (b) =>
            b.counsellorId === av.counsellorId && b.startTime < slotEnd && b.endTime > slotStart,
        );
        if (isBooked) continue;

        slots.push({
          counsellorId: av.counsellorId,
          counsellorName: av.counsellor.name,
          counsellorDesignation: av.counsellor.designation,
          startTime: slotStart.toISOString(),
          endTime: slotEnd.toISOString(),
          durationMinutes: av.slotDurationMinutes,
          defaultMode: av.defaultMode,
          defaultRoom: av.defaultRoom,
          defaultMeetingLink: av.defaultMeetingLink,
        });
      }
    }
  }

  slots.sort((a, b) => a.startTime.localeCompare(b.startTime));
  return slots;
}

// =============================================================================
// Bookings (Double-Booking Prevention & Strict Confidentiality)
// =============================================================================

export async function bookSlot(authUser: AuthUser, input: CreateBookingInput) {
  if (authUser.role !== Role.STUDENT) {
    throw new AppError('Only students can book counselling sessions.', 403, 'FORBIDDEN');
  }

  const startTime = new Date(input.startTime);
  const endTime = new Date(input.endTime);
  if (
    Number.isNaN(startTime.getTime()) ||
    Number.isNaN(endTime.getTime()) ||
    endTime <= startTime
  ) {
    throw new AppError('Invalid session time range.', 400, 'INVALID_TIME_RANGE');
  }
  if (startTime.getTime() <= Date.now()) {
    throw new AppError('Cannot book a session in the past.', 400, 'PAST_SLOT');
  }

  const counsellor = await prisma.user.findUnique({
    where: { id: input.counsellorId },
    select: { id: true, name: true, role: true, isActive: true },
  });
  if (!counsellor || !counsellor.isActive || counsellor.role !== Role.COUNSELLOR) {
    throw new AppError('Counsellor not found or inactive.', 404, 'COUNSELLOR_NOT_FOUND');
  }

  // Pull default room/meeting link from matching availability block if any
  const matchingDay = JS_DAY_TO_ENUM[startTime.getUTCDay()];
  const availability = await prisma.counsellingAvailability.findFirst({
    where: { counsellorId: counsellor.id, dayOfWeek: matchingDay, isActive: true },
    select: { defaultRoom: true, defaultMeetingLink: true },
  });

  const booking = await prisma.$transaction(async (tx) => {
    const counsellorConflict = await tx.counsellingBooking.findFirst({
      where: {
        counsellorId: counsellor.id,
        status: CounsellingBookingStatus.BOOKED,
        startTime: { lt: endTime },
        endTime: { gt: startTime },
      },
      select: { id: true },
    });
    if (counsellorConflict) {
      throw new AppError(
        'This time slot has already been booked. Please choose another slot.',
        409,
        'SLOT_ALREADY_BOOKED',
      );
    }

    const studentConflict = await tx.counsellingBooking.findFirst({
      where: {
        studentId: authUser.id,
        status: CounsellingBookingStatus.BOOKED,
        startTime: { lt: endTime },
        endTime: { gt: startTime },
      },
      select: { id: true },
    });
    if (studentConflict) {
      throw new AppError(
        'You already have a counselling session booked during this time.',
        409,
        'STUDENT_TIME_CONFLICT',
      );
    }

    return tx.counsellingBooking.create({
      data: {
        counsellorId: counsellor.id,
        studentId: authUser.id,
        startTime,
        endTime,
        topic: input.topic,
        mode: input.mode,
        room:
          input.mode === CounsellingMode.IN_PERSON
            ? (availability?.defaultRoom ?? 'Counselling Room')
            : null,
        meetingLink:
          input.mode === CounsellingMode.ONLINE ? (availability?.defaultMeetingLink ?? null) : null,
        studentNote: input.studentNote ?? null,
        status: CounsellingBookingStatus.BOOKED,
      },
      select: {
        id: true,
        counsellorId: true,
        startTime: true,
        endTime: true,
        topic: true,
        mode: true,
        room: true,
        meetingLink: true,
        studentNote: true,
        status: true,
        createdAt: true,
        counsellor: { select: { id: true, name: true, designation: true } },
      },
    });
  });

  // Generic notifications only — NEVER include studentNote, topic, or sensitive text
  try {
    await Promise.all([
      notify(counsellor.id, {
        type: 'COUNSELLING_BOOKED',
        title: 'New counselling appointment',
        body: `A session has been scheduled for ${startTime.toUTCString()}.`,
        link: '/counselling',
      }),
      notify(authUser.id, {
        type: 'COUNSELLING_BOOKED',
        title: 'Counselling appointment confirmed',
        body: `Your session is scheduled for ${startTime.toUTCString()}.`,
        link: '/counselling',
      }),
    ]);
  } catch {
    // Do not fail booking on notification issues
  }

  return booking;
}

export async function listMyStudentBookings(authUser: AuthUser) {
  if (authUser.role !== Role.STUDENT) {
    throw new AppError('Only students can view their personal booking history.', 403, 'FORBIDDEN');
  }

  const rows = await prisma.counsellingBooking.findMany({
    where: { studentId: authUser.id },
    orderBy: { startTime: 'desc' },
    select: {
      id: true,
      startTime: true,
      endTime: true,
      topic: true,
      mode: true,
      room: true,
      meetingLink: true,
      studentNote: true,
      status: true,
      cancelledAt: true,
      createdAt: true,
      counsellor: { select: { id: true, name: true, designation: true } },
    },
  });

  const now = new Date();
  return {
    upcoming: rows
      .filter((r) => r.status === CounsellingBookingStatus.BOOKED && r.endTime >= now)
      .sort((a, b) => a.startTime.getTime() - b.startTime.getTime()),
    past: rows.filter((r) => r.status !== CounsellingBookingStatus.BOOKED || r.endTime < now),
    cutoffHours: getCutoffHours(),
  };
}

export async function listCounsellorDashboard(authUser: AuthUser) {
  // Confidentiality: ONLY assigned counsellor can view sessions, student details, and notes.
  // Admins are explicitly forbidden from reading session contents.
  if (authUser.role !== Role.COUNSELLOR) {
    throw new AppError(
      'Confidentiality restriction: only the assigned counsellor may access session details.',
      403,
      'CONFIDENTIAL_ACCESS_DENIED',
    );
  }

  const now = new Date();
  const startOfToday = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const endOfToday = new Date(startOfToday.getTime() + 24 * 60 * 60 * 1000 - 1);

  const rows = await prisma.counsellingBooking.findMany({
    where: { counsellorId: authUser.id },
    orderBy: { startTime: 'asc' },
    select: {
      id: true,
      startTime: true,
      endTime: true,
      topic: true,
      mode: true,
      room: true,
      meetingLink: true,
      studentNote: true,
      status: true,
      cancelledAt: true,
      student: {
        select: { id: true, name: true, email: true, semester: true, rollNumber: true },
      },
      sessionNote: {
        select: {
          id: true,
          content: true,
          followUpRecommended: true,
          updatedAt: true,
        },
      },
    },
  });

  return {
    today: rows.filter(
      (r) =>
        r.status !== CounsellingBookingStatus.CANCELLED &&
        r.startTime >= startOfToday &&
        r.startTime <= endOfToday,
    ),
    upcoming: rows.filter(
      (r) => r.status === CounsellingBookingStatus.BOOKED && r.startTime > endOfToday,
    ),
    past: rows
      .filter((r) => r.startTime < startOfToday || r.status !== CounsellingBookingStatus.BOOKED)
      .sort((a, b) => b.startTime.getTime() - a.startTime.getTime()),
  };
}

export async function cancelBooking(authUser: AuthUser, bookingId: string) {
  const existing = await prisma.counsellingBooking.findUnique({ where: { id: bookingId } });
  if (!existing) {
    throw new AppError('Booking not found', 404, 'BOOKING_NOT_FOUND');
  }

  const isStudentOwner = authUser.role === Role.STUDENT && existing.studentId === authUser.id;
  const isAssignedCounsellor =
    authUser.role === Role.COUNSELLOR && existing.counsellorId === authUser.id;
  if (!isStudentOwner && !isAssignedCounsellor) {
    throw new AppError('Access denied for this booking.', 403, 'FORBIDDEN');
  }

  if (existing.status !== CounsellingBookingStatus.BOOKED) {
    throw new AppError('Only active booked sessions can be cancelled.', 400, 'INVALID_STATUS');
  }

  if (isStudentOwner) {
    assertWithinCutoff(existing.startTime, 'cancelled');
  }

  const updated = await prisma.counsellingBooking.update({
    where: { id: bookingId },
    data: {
      status: CounsellingBookingStatus.CANCELLED,
      cancelledAt: new Date(),
      cancelledById: authUser.id,
    },
    select: { id: true, status: true, cancelledAt: true, startTime: true },
  });

  const otherUserId = isStudentOwner ? existing.counsellorId : existing.studentId;
  try {
    await notify(otherUserId, {
      type: 'COUNSELLING_CANCELLED',
      title: 'Counselling session cancelled',
      body: 'An upcoming counselling appointment has been cancelled.',
      link: '/counselling',
    });
  } catch {
    // ignore
  }

  return updated;
}

export async function rescheduleBooking(
  authUser: AuthUser,
  bookingId: string,
  input: RescheduleBookingInput,
) {
  const existing = await prisma.counsellingBooking.findUnique({ where: { id: bookingId } });
  if (!existing) {
    throw new AppError('Booking not found', 404, 'BOOKING_NOT_FOUND');
  }

  if (authUser.role !== Role.STUDENT || existing.studentId !== authUser.id) {
    throw new AppError('Only the booking student can reschedule this session.', 403, 'FORBIDDEN');
  }
  if (existing.status !== CounsellingBookingStatus.BOOKED) {
    throw new AppError('Only active booked sessions can be rescheduled.', 400, 'INVALID_STATUS');
  }

  assertWithinCutoff(existing.startTime, 'rescheduled');

  const nextStart = new Date(input.startTime);
  const nextEnd = new Date(input.endTime);
  if (nextEnd <= nextStart || nextStart.getTime() <= Date.now()) {
    throw new AppError('Invalid new session time range.', 400, 'INVALID_TIME_RANGE');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const conflict = await tx.counsellingBooking.findFirst({
      where: {
        id: { not: bookingId },
        counsellorId: existing.counsellorId,
        status: CounsellingBookingStatus.BOOKED,
        startTime: { lt: nextEnd },
        endTime: { gt: nextStart },
      },
      select: { id: true },
    });
    if (conflict) {
      throw new AppError(
        'The requested new time slot is already booked.',
        409,
        'SLOT_ALREADY_BOOKED',
      );
    }

    return tx.counsellingBooking.update({
      where: { id: bookingId },
      data: {
        startTime: nextStart,
        endTime: nextEnd,
        ...(input.mode ? { mode: input.mode } : {}),
        reminderSentAt: null,
      },
      select: {
        id: true,
        startTime: true,
        endTime: true,
        mode: true,
        status: true,
      },
    });
  });

  try {
    await notify(existing.counsellorId, {
      type: 'COUNSELLING_RESCHEDULED',
      title: 'Counselling session rescheduled',
      body: `An upcoming session has been moved to ${nextStart.toUTCString()}.`,
      link: '/counselling',
    });
  } catch {
    // ignore
  }

  return updated;
}

export async function updateBookingDetails(
  authUser: AuthUser,
  bookingId: string,
  input: UpdateBookingDetailsInput,
) {
  const existing = await prisma.counsellingBooking.findUnique({ where: { id: bookingId } });
  if (!existing) {
    throw new AppError('Booking not found', 404, 'BOOKING_NOT_FOUND');
  }

  if (authUser.role !== Role.COUNSELLOR || existing.counsellorId !== authUser.id) {
    throw new AppError(
      'Confidentiality restriction: only the assigned counsellor may update this session.',
      403,
      'CONFIDENTIAL_ACCESS_DENIED',
    );
  }

  return prisma.counsellingBooking.update({
    where: { id: bookingId },
    data: {
      ...(input.room !== undefined ? { room: input.room } : {}),
      ...(input.meetingLink !== undefined ? { meetingLink: input.meetingLink || null } : {}),
      ...(input.status === 'COMPLETED' ? { status: CounsellingBookingStatus.COMPLETED } : {}),
    },
    select: {
      id: true,
      room: true,
      meetingLink: true,
      status: true,
      updatedAt: true,
    },
  });
}

// =============================================================================
// Private Session Notes (Assigned Counsellor ONLY — NOT even ADMIN!)
// =============================================================================

export async function getSessionNote(authUser: AuthUser, bookingId: string) {
  const booking = await prisma.counsellingBooking.findUnique({
    where: { id: bookingId },
    select: { id: true, counsellorId: true },
  });
  if (!booking) {
    throw new AppError('Booking not found', 404, 'BOOKING_NOT_FOUND');
  }

  if (authUser.role !== Role.COUNSELLOR || booking.counsellorId !== authUser.id) {
    throw new AppError(
      'Confidentiality restriction: session notes are visible ONLY to the assigned counsellor.',
      403,
      'CONFIDENTIAL_ACCESS_DENIED',
    );
  }

  return prisma.counsellingSessionNote.findUnique({
    where: { bookingId },
  });
}

export async function upsertSessionNote(
  authUser: AuthUser,
  bookingId: string,
  input: UpsertSessionNoteInput,
) {
  const booking = await prisma.counsellingBooking.findUnique({
    where: { id: bookingId },
    select: { id: true, counsellorId: true },
  });
  if (!booking) {
    throw new AppError('Booking not found', 404, 'BOOKING_NOT_FOUND');
  }

  if (authUser.role !== Role.COUNSELLOR || booking.counsellorId !== authUser.id) {
    throw new AppError(
      'Confidentiality restriction: session notes can ONLY be edited by the assigned counsellor.',
      403,
      'CONFIDENTIAL_ACCESS_DENIED',
    );
  }

  // Never log note text or send it in notifications
  return prisma.counsellingSessionNote.upsert({
    where: { bookingId },
    create: {
      bookingId,
      counsellorId: authUser.id,
      content: input.content,
      followUpRecommended: input.followUpRecommended,
    },
    update: {
      content: input.content,
      followUpRecommended: input.followUpRecommended,
    },
  });
}

// =============================================================================
// Admin Aggregated Stats ONLY (Zero Personal/Content Data)
// =============================================================================

export async function getAggregatedStats(authUser: AuthUser) {
  if (authUser.role !== Role.ADMIN && authUser.role !== Role.COUNSELLOR) {
    throw new AppError('Admin or counsellor access required.', 403, 'FORBIDDEN');
  }

  const [totalBookings, byStatusRows, byTopicRows, byModeRows, activeCounsellors, totalResources] =
    await Promise.all([
      prisma.counsellingBooking.count(),
      prisma.counsellingBooking.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.counsellingBooking.groupBy({ by: ['topic'], _count: { _all: true } }),
      prisma.counsellingBooking.groupBy({ by: ['mode'], _count: { _all: true } }),
      prisma.user.count({ where: { role: Role.COUNSELLOR, isActive: true } }),
      prisma.counsellingResource.count({ where: { isPublished: true } }),
    ]);

  const byStatus: Record<CounsellingBookingStatus, number> = {
    BOOKED: 0,
    COMPLETED: 0,
    CANCELLED: 0,
  };
  for (const r of byStatusRows) byStatus[r.status] = r._count._all;

  const byTopic: Record<CounsellingTopic, number> = {
    STRESS: 0,
    ACADEMICS: 0,
    CAREER: 0,
    PERSONAL: 0,
    OTHER: 0,
  };
  for (const r of byTopicRows) byTopic[r.topic] = r._count._all;

  const byMode: Record<CounsellingMode, number> = {
    IN_PERSON: 0,
    ONLINE: 0,
  };
  for (const r of byModeRows) byMode[r.mode] = r._count._all;

  return {
    totalBookings,
    activeCounsellors,
    totalResources,
    byStatus,
    byTopic,
    byMode,
  };
}

// =============================================================================
// Resources & Helplines
// =============================================================================

export async function listResources(authUser: AuthUser) {
  const canManage = authUser.role === Role.COUNSELLOR || authUser.role === Role.ADMIN;
  const resources = await prisma.counsellingResource.findMany({
    where: canManage ? undefined : { isPublished: true },
    orderBy: [{ isUrgent: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'desc' }],
    select: {
      id: true,
      title: true,
      summary: true,
      content: true,
      category: true,
      resourceType: true,
      phone: true,
      url: true,
      isPublished: true,
      isUrgent: true,
      sortOrder: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return {
    urgentHelplines: getUrgentHelplines(),
    resources,
  };
}

export async function createResource(authUser: AuthUser, input: CreateResourceInput) {
  if (authUser.role !== Role.COUNSELLOR && authUser.role !== Role.ADMIN) {
    throw new AppError('Only counsellors or admins can publish resources.', 403, 'FORBIDDEN');
  }
  return prisma.counsellingResource.create({
    data: {
      title: input.title,
      summary: input.summary,
      content: input.content,
      category: input.category,
      resourceType: input.resourceType,
      phone: input.phone || null,
      url: input.url || null,
      isPublished: input.isPublished,
      isUrgent: input.isUrgent,
      sortOrder: input.sortOrder,
      authorId: authUser.id,
    },
  });
}

export async function updateResource(authUser: AuthUser, id: string, input: UpdateResourceInput) {
  if (authUser.role !== Role.COUNSELLOR && authUser.role !== Role.ADMIN) {
    throw new AppError('Only counsellors or admins can update resources.', 403, 'FORBIDDEN');
  }
  const existing = await prisma.counsellingResource.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Resource not found', 404, 'RESOURCE_NOT_FOUND');
  }

  return prisma.counsellingResource.update({
    where: { id },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.summary !== undefined ? { summary: input.summary } : {}),
      ...(input.content !== undefined ? { content: input.content } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.resourceType !== undefined ? { resourceType: input.resourceType } : {}),
      ...(input.phone !== undefined ? { phone: input.phone || null } : {}),
      ...(input.url !== undefined ? { url: input.url || null } : {}),
      ...(input.isPublished !== undefined ? { isPublished: input.isPublished } : {}),
      ...(input.isUrgent !== undefined ? { isUrgent: input.isUrgent } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
    },
  });
}

export async function deleteResource(authUser: AuthUser, id: string) {
  if (authUser.role !== Role.COUNSELLOR && authUser.role !== Role.ADMIN) {
    throw new AppError('Only counsellors or admins can delete resources.', 403, 'FORBIDDEN');
  }
  const existing = await prisma.counsellingResource.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Resource not found', 404, 'RESOURCE_NOT_FOUND');
  }
  await prisma.counsellingResource.delete({ where: { id } });
  return { id, deleted: true };
}

// =============================================================================
// Private Student Weekly Wellbeing Check-In
// =============================================================================

export async function listMyWellbeingCheckIns(authUser: AuthUser) {
  if (authUser.role !== Role.STUDENT) {
    throw new AppError(
      'Wellbeing check-in history is strictly private to individual students.',
      403,
      'CONFIDENTIAL_ACCESS_DENIED',
    );
  }

  return prisma.wellbeingCheckIn.findMany({
    where: { studentId: authUser.id },
    orderBy: { weekStart: 'asc' },
    take: 52,
    select: {
      id: true,
      moodScore: true,
      moodLabel: true,
      energyScore: true,
      reflection: true,
      weekStart: true,
      updatedAt: true,
    },
  });
}

export async function upsertMyWellbeingCheckIn(
  authUser: AuthUser,
  input: UpsertWellbeingCheckInInput,
) {
  if (authUser.role !== Role.STUDENT) {
    throw new AppError('Only students can submit personal mood check-ins.', 403, 'FORBIDDEN');
  }

  const weekStart = getWeekStartUtc(input.weekStart);
  const moodLabel = input.moodLabel ?? MOOD_BY_SCORE[input.moodScore] ?? WellbeingMood.NEUTRAL;

  return prisma.wellbeingCheckIn.upsert({
    where: {
      studentId_weekStart: {
        studentId: authUser.id,
        weekStart,
      },
    },
    create: {
      studentId: authUser.id,
      moodScore: input.moodScore,
      moodLabel,
      energyScore: input.energyScore ?? null,
      reflection: input.reflection ?? null,
      weekStart,
    },
    update: {
      moodScore: input.moodScore,
      moodLabel,
      energyScore: input.energyScore ?? null,
      reflection: input.reflection ?? null,
    },
    select: {
      id: true,
      moodScore: true,
      moodLabel: true,
      energyScore: true,
      reflection: true,
      weekStart: true,
      updatedAt: true,
    },
  });
}

// =============================================================================
// Generic Upcoming Session Reminder Job (NO sensitive details!)
// =============================================================================

export async function sendUpcomingCounsellingReminders(now = new Date()) {
  const windowEnd = new Date(now.getTime() + getReminderMinutes() * 60 * 1000);
  const due = await prisma.counsellingBooking.findMany({
    where: {
      status: CounsellingBookingStatus.BOOKED,
      reminderSentAt: null,
      startTime: { gt: now, lte: windowEnd },
    },
    select: { id: true, studentId: true, counsellorId: true, startTime: true },
  });

  for (const b of due) {
    try {
      await notify([b.studentId, b.counsellorId], {
        type: 'COUNSELLING_REMINDER',
        title: 'Upcoming appointment reminder',
        body: 'You have an upcoming counselling session starting soon.',
        link: '/counselling',
      });
      await prisma.counsellingBooking.update({
        where: { id: b.id },
        data: { reminderSentAt: now },
      });
    } catch {
      // skip individual failures
    }
  }

  return { remindedCount: due.length };
}

let reminderTimer: NodeJS.Timeout | null = null;

export function startCounsellingReminderCron(): void {
  if (reminderTimer || process.env.NODE_ENV === 'test' || process.env.VITEST) return;
  reminderTimer = setInterval(
    () => {
      void sendUpcomingCounsellingReminders().catch(() => {
        // swallow transient errors
      });
    },
    5 * 60 * 1000,
  );
  reminderTimer.unref();
}
