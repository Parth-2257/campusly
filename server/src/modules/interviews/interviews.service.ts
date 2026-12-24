import {
  InterviewBookingStatus,
  InterviewSlotStatus,
  InterviewTopic,
  Prisma,
  Role,
} from '@prisma/client';
import { prisma } from '../../config/db.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import { notify } from '../notifications/notifications.service.js';
import type {
  CancelBookingInput,
  CreateBookingInput,
  CreateSlotInput,
  ListMentorsQuery,
  ListSlotsQuery,
  RescheduleBookingInput,
  SubmitFeedbackInput,
  UpdateBookingInput,
  UpdateSlotInput,
} from './interviews.validation.js';

const MENTOR_ELIGIBLE_ROLES: Role[] = [
  Role.TEACHER,
  Role.PLACEMENT_OFFICER,
  Role.ADMIN,
  Role.ALUMNI,
];

const userSummarySelect = {
  id: true,
  name: true,
  role: true,
  designation: true,
  avatarUrl: true,
  bio: true,
  department: { select: { id: true, code: true, name: true } },
  alumniProfile: {
    select: {
      id: true,
      company: true,
      jobRole: true,
      graduationYear: true,
      location: true,
      skills: true,
      linkedinUrl: true,
      openToMentoring: true,
      isVerified: true,
    },
  },
} satisfies Prisma.UserSelect;

const studentSummarySelect = {
  id: true,
  name: true,
  email: true,
  rollNumber: true,
  year: true,
  semester: true,
  section: true,
  avatarUrl: true,
  department: { select: { id: true, code: true, name: true } },
} satisfies Prisma.UserSelect;

export function getInterviewCutoffHours(): number {
  const raw = Number(process.env.INTERVIEW_CUTOFF_HOURS ?? 2);
  return Number.isFinite(raw) && raw >= 0 ? raw : 2;
}

export function getInterviewReminderMinutes(): number {
  const raw = Number(process.env.INTERVIEW_REMINDER_MINUTES ?? 60);
  return Number.isFinite(raw) && raw > 0 ? raw : 60;
}

export function canModifyBeforeCutoff(slotStartTime: Date, now = new Date()): boolean {
  const cutoffMs = getInterviewCutoffHours() * 60 * 60 * 1000;
  return slotStartTime.getTime() - now.getTime() >= cutoffMs;
}

export function computeOverallScore(
  communication: number,
  technical: number,
  confidence: number,
): number {
  return Number(((communication + technical + confidence) / 3).toFixed(2));
}

export async function assertCanActAsMentor(authUser: AuthUser): Promise<void> {
  if (!MENTOR_ELIGIBLE_ROLES.includes(authUser.role)) {
    throw new AppError(
      'Only teachers, verified alumni, placement officers, or admins can host mock interviews',
      403,
      'FORBIDDEN',
    );
  }

  if (authUser.role === Role.ALUMNI) {
    const alumniProfile = await prisma.alumniProfile.findUnique({
      where: { userId: authUser.id },
      select: { isVerified: true },
    });
    if (!alumniProfile || !alumniProfile.isVerified) {
      throw new AppError(
        'Your alumni profile must be verified by an admin before hosting mock interviews',
        403,
        'ALUMNI_NOT_VERIFIED',
      );
    }
  }
}

export async function getMeta(authUser: AuthUser) {
  let isVerifiedAlumni = false;
  if (authUser.role === Role.ALUMNI) {
    const profile = await prisma.alumniProfile.findUnique({
      where: { userId: authUser.id },
      select: { isVerified: true },
    });
    isVerifiedAlumni = Boolean(profile?.isVerified);
  }

  const canMentor =
    authUser.role === Role.TEACHER ||
    authUser.role === Role.PLACEMENT_OFFICER ||
    authUser.role === Role.ADMIN ||
    (authUser.role === Role.ALUMNI && isVerifiedAlumni);

  const departments = await prisma.department.findMany({
    orderBy: { code: 'asc' },
    select: { id: true, code: true, name: true },
  });

  return {
    topics: Object.values(InterviewTopic),
    mentorRoles: MENTOR_ELIGIBLE_ROLES,
    cutoffHours: getInterviewCutoffHours(),
    reminderMinutes: getInterviewReminderMinutes(),
    canMentor,
    isVerifiedAlumni,
    canBook: authUser.role === Role.STUDENT,
    departments,
  };
}

export async function listMentors(query: ListMentorsQuery) {
  const now = new Date();
  const allowedFilterRoles =
    query.role && MENTOR_ELIGIBLE_ROLES.includes(query.role) ? [query.role] : MENTOR_ELIGIBLE_ROLES;

  const where: Prisma.UserWhereInput = {
    isActive: true,
    role: { in: allowedFilterRoles },
    OR: [
      { role: { in: [Role.TEACHER, Role.PLACEMENT_OFFICER, Role.ADMIN] } },
      {
        role: Role.ALUMNI,
        alumniProfile: { is: { isVerified: true } },
      },
    ],
    ...(query.departmentId ? { departmentId: query.departmentId } : {}),
    ...(query.topic
      ? {
          interviewSlots: {
            some: {
              status: InterviewSlotStatus.OPEN,
              startTime: { gt: now },
              topics: { has: query.topic },
            },
          },
        }
      : {}),
    ...(query.search
      ? {
          AND: [
            {
              OR: [
                { name: { contains: query.search, mode: 'insensitive' } },
                { designation: { contains: query.search, mode: 'insensitive' } },
                {
                  alumniProfile: {
                    is: {
                      OR: [
                        { company: { contains: query.search, mode: 'insensitive' } },
                        { jobRole: { contains: query.search, mode: 'insensitive' } },
                      ],
                    },
                  },
                },
              ],
            },
          ],
        }
      : {}),
  };

  const skip = (query.page - 1) * query.limit;
  const [total, mentors] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      select: {
        ...userSummarySelect,
        interviewSlots: {
          where: { status: InterviewSlotStatus.OPEN, startTime: { gt: now } },
          orderBy: { startTime: 'asc' },
          take: 5,
          select: {
            id: true,
            startTime: true,
            endTime: true,
            topics: true,
            title: true,
          },
        },
        _count: {
          select: {
            mentorInterviewBookings: {
              where: { status: InterviewBookingStatus.COMPLETED },
            },
          },
        },
      },
      orderBy: [{ role: 'asc' }, { name: 'asc' }],
      skip,
      take: query.limit,
    }),
  ]);

  const items = mentors.map((m) => {
    const topicSet = new Set<InterviewTopic>();
    for (const slot of m.interviewSlots) {
      for (const topic of slot.topics) topicSet.add(topic);
    }
    return {
      id: m.id,
      name: m.name,
      role: m.role,
      designation: m.designation,
      avatarUrl: m.avatarUrl,
      bio: m.bio,
      department: m.department,
      alumniProfile: m.alumniProfile,
      upcomingOpenSlots: m.interviewSlots,
      openSlotsCount: m.interviewSlots.length,
      availableTopics: Array.from(topicSet),
      completedSessionsCount: m._count.mentorInterviewBookings,
    };
  });

  return {
    items,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function listSlots(query: ListSlotsQuery) {
  const now = new Date();
  const where: Prisma.InterviewSlotWhereInput = {
    ...(query.mentorId ? { mentorId: query.mentorId } : {}),
    ...(query.status ? { status: query.status } : { status: InterviewSlotStatus.OPEN }),
    ...(query.topic ? { topics: { has: query.topic } } : {}),
    ...(query.onlyUpcoming || query.from || query.to
      ? {
          startTime: {
            ...(query.onlyUpcoming ? { gt: now } : {}),
            ...(query.from ? { gte: new Date(query.from) } : {}),
            ...(query.to ? { lte: new Date(query.to) } : {}),
          },
        }
      : {}),
  };

  const skip = (query.page - 1) * query.limit;
  const [total, items] = await Promise.all([
    prisma.interviewSlot.count({ where }),
    prisma.interviewSlot.findMany({
      where,
      include: { mentor: { select: userSummarySelect } },
      orderBy: { startTime: 'asc' },
      skip,
      take: query.limit,
    }),
  ]);

  return {
    items,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function createSlot(authUser: AuthUser, input: CreateSlotInput) {
  await assertCanActAsMentor(authUser);

  const startTime = new Date(input.startTime);
  const endTime = new Date(input.endTime);
  const now = new Date();

  if (startTime.getTime() <= now.getTime()) {
    throw new AppError('Slot start time must be in the future', 400, 'INVALID_SLOT_TIME');
  }

  const durationMinutes = (endTime.getTime() - startTime.getTime()) / (60 * 1000);
  if (durationMinutes < 15 || durationMinutes > 180) {
    throw new AppError(
      'Interview slot duration must be between 15 and 180 minutes',
      400,
      'INVALID_SLOT_DURATION',
    );
  }

  const overlapping = await prisma.interviewSlot.findFirst({
    where: {
      mentorId: authUser.id,
      status: { not: InterviewSlotStatus.CANCELLED },
      startTime: { lt: endTime },
      endTime: { gt: startTime },
    },
    select: { id: true },
  });

  if (overlapping) {
    throw new AppError(
      'You already have an interview slot overlapping this time range',
      409,
      'SLOT_TIME_CONFLICT',
    );
  }

  return prisma.interviewSlot.create({
    data: {
      mentorId: authUser.id,
      startTime,
      endTime,
      topics: Array.from(new Set(input.topics)),
      title: input.title ?? null,
      notes: input.notes ?? null,
      meetingLink: input.meetingLink ?? null,
      status: InterviewSlotStatus.OPEN,
    },
    include: { mentor: { select: userSummarySelect } },
  });
}

export async function updateSlot(authUser: AuthUser, slotId: string, input: UpdateSlotInput) {
  const existing = await prisma.interviewSlot.findUnique({ where: { id: slotId } });
  if (!existing) {
    throw new AppError('Interview slot not found', 404, 'SLOT_NOT_FOUND');
  }
  if (existing.mentorId !== authUser.id && authUser.role !== Role.ADMIN) {
    throw new AppError('You can only update your own interview slots', 403, 'FORBIDDEN');
  }
  if (existing.status !== InterviewSlotStatus.OPEN) {
    throw new AppError('Only open unbooked slots can be edited directly', 400, 'SLOT_NOT_EDITABLE');
  }

  const nextStart = input.startTime ? new Date(input.startTime) : existing.startTime;
  const nextEnd = input.endTime ? new Date(input.endTime) : existing.endTime;
  if (nextEnd.getTime() <= nextStart.getTime()) {
    throw new AppError('End time must be after start time', 400, 'INVALID_SLOT_TIME');
  }

  if (input.startTime || input.endTime) {
    const overlapping = await prisma.interviewSlot.findFirst({
      where: {
        id: { not: slotId },
        mentorId: existing.mentorId,
        status: { not: InterviewSlotStatus.CANCELLED },
        startTime: { lt: nextEnd },
        endTime: { gt: nextStart },
      },
      select: { id: true },
    });
    if (overlapping) {
      throw new AppError('Updated time overlaps another slot', 409, 'SLOT_TIME_CONFLICT');
    }
  }

  return prisma.interviewSlot.update({
    where: { id: slotId },
    data: {
      ...(input.startTime ? { startTime: nextStart } : {}),
      ...(input.endTime ? { endTime: nextEnd } : {}),
      ...(input.topics ? { topics: Array.from(new Set(input.topics)) } : {}),
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      ...(input.meetingLink !== undefined ? { meetingLink: input.meetingLink } : {}),
    },
    include: { mentor: { select: userSummarySelect } },
  });
}

export async function deleteSlot(authUser: AuthUser, slotId: string) {
  const existing = await prisma.interviewSlot.findUnique({
    where: { id: slotId },
    include: {
      bookings: {
        where: { status: InterviewBookingStatus.BOOKED },
        select: { id: true },
      },
    },
  });

  if (!existing) {
    throw new AppError('Interview slot not found', 404, 'SLOT_NOT_FOUND');
  }
  if (existing.mentorId !== authUser.id && authUser.role !== Role.ADMIN) {
    throw new AppError('You can only cancel your own interview slots', 403, 'FORBIDDEN');
  }
  if (existing.bookings.length > 0) {
    throw new AppError(
      'This slot has an active booking. Cancel the booking instead.',
      400,
      'SLOT_HAS_ACTIVE_BOOKING',
    );
  }

  await prisma.interviewSlot.update({
    where: { id: slotId },
    data: { status: InterviewSlotStatus.CANCELLED },
  });

  return { id: slotId, cancelled: true };
}

export async function createBooking(authUser: AuthUser, input: CreateBookingInput) {
  if (authUser.role !== Role.STUDENT) {
    throw new AppError('Only students can book mock interview slots', 403, 'FORBIDDEN');
  }

  const now = new Date();
  const booking = await prisma.$transaction(async (tx) => {
    const slot = await tx.interviewSlot.findUnique({
      where: { id: input.slotId },
      include: {
        mentor: {
          select: { id: true, name: true, isActive: true, role: true },
        },
      },
    });

    if (!slot) {
      throw new AppError('Interview slot not found', 404, 'SLOT_NOT_FOUND');
    }
    if (!slot.mentor.isActive) {
      throw new AppError('Mentor account is inactive', 400, 'MENTOR_INACTIVE');
    }
    if (slot.mentorId === authUser.id) {
      throw new AppError(
        'You cannot book your own interview slot',
        400,
        'SELF_BOOKING_NOT_ALLOWED',
      );
    }
    if (slot.status !== InterviewSlotStatus.OPEN) {
      throw new AppError(
        'This interview slot is already booked or unavailable',
        409,
        'SLOT_ALREADY_BOOKED',
      );
    }
    if (slot.startTime.getTime() <= now.getTime()) {
      throw new AppError('Cannot book a slot that has already started', 400, 'SLOT_EXPIRED');
    }
    if (!slot.topics.includes(input.topic)) {
      throw new AppError(
        `Topic ${input.topic} is not offered in this slot`,
        400,
        'TOPIC_NOT_SUPPORTED',
      );
    }

    const existingSlotBooking = await tx.interviewBooking.findFirst({
      where: { slotId: slot.id, status: InterviewBookingStatus.BOOKED },
      select: { id: true },
    });
    if (existingSlotBooking) {
      throw new AppError('This interview slot is already booked', 409, 'SLOT_ALREADY_BOOKED');
    }

    const overlappingStudentBooking = await tx.interviewBooking.findFirst({
      where: {
        studentId: authUser.id,
        status: InterviewBookingStatus.BOOKED,
        slot: {
          startTime: { lt: slot.endTime },
          endTime: { gt: slot.startTime },
        },
      },
      select: { id: true },
    });
    if (overlappingStudentBooking) {
      throw new AppError(
        'You already have another mock interview booked during this time',
        409,
        'STUDENT_TIME_CONFLICT',
      );
    }

    const claimed = await tx.interviewSlot.updateMany({
      where: { id: slot.id, status: InterviewSlotStatus.OPEN },
      data: { status: InterviewSlotStatus.BOOKED },
    });
    if (claimed.count !== 1) {
      throw new AppError(
        'This interview slot was just booked by someone else',
        409,
        'SLOT_ALREADY_BOOKED',
      );
    }

    return tx.interviewBooking.create({
      data: {
        slotId: slot.id,
        mentorId: slot.mentorId,
        studentId: authUser.id,
        topic: input.topic,
        meetingLink: slot.meetingLink ?? null,
        studentNotes: input.studentNotes ?? null,
        status: InterviewBookingStatus.BOOKED,
      },
      include: {
        slot: true,
        mentor: { select: userSummarySelect },
        student: { select: studentSummarySelect },
        feedback: true,
      },
    });
  });

  const whenLabel = booking.slot.startTime.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  void notify(booking.mentorId, {
    type: 'INTERVIEW',
    title: 'New Mock Interview Booked',
    body: `${booking.student.name} booked a ${booking.topic.replace('_', ' ')} mock interview for ${whenLabel}.`,
    link: '/interviews?tab=mentor',
    metadata: { bookingId: booking.id },
  }).catch(() => {});

  void notify(booking.studentId, {
    type: 'INTERVIEW',
    title: 'Mock Interview Confirmed',
    body: `Your ${booking.topic.replace('_', ' ')} session with ${booking.mentor.name} is scheduled for ${whenLabel}.`,
    link: '/interviews',
    metadata: { bookingId: booking.id },
  }).catch(() => {});

  return booking;
}

export async function listMyBookings(authUser: AuthUser) {
  return prisma.interviewBooking.findMany({
    where: { studentId: authUser.id },
    include: {
      slot: true,
      mentor: { select: userSummarySelect },
      feedback: true,
    },
    orderBy: [{ slot: { startTime: 'desc' } }, { createdAt: 'desc' }],
  });
}

export async function getMentorDashboard(authUser: AuthUser) {
  await assertCanActAsMentor(authUser);

  const now = new Date();
  const [bookings, openSlots] = await Promise.all([
    prisma.interviewBooking.findMany({
      where: { mentorId: authUser.id },
      include: {
        slot: true,
        student: { select: studentSummarySelect },
        feedback: true,
      },
      orderBy: [{ slot: { startTime: 'asc' } }],
    }),
    prisma.interviewSlot.findMany({
      where: {
        mentorId: authUser.id,
        status: InterviewSlotStatus.OPEN,
        startTime: { gt: now },
      },
      orderBy: { startTime: 'asc' },
    }),
  ]);

  const upcomingSessions = bookings.filter(
    (b) => b.status === InterviewBookingStatus.BOOKED && b.slot.startTime.getTime() > now.getTime(),
  );
  const pastSessions = bookings
    .filter(
      (b) =>
        b.status !== InterviewBookingStatus.BOOKED || b.slot.startTime.getTime() <= now.getTime(),
    )
    .sort((a, b) => b.slot.startTime.getTime() - a.slot.startTime.getTime());

  const feedbackPending = bookings.filter(
    (b) =>
      !b.feedback &&
      (b.status === InterviewBookingStatus.COMPLETED ||
        (b.status === InterviewBookingStatus.BOOKED &&
          b.slot.startTime.getTime() <= now.getTime())),
  );

  return {
    openSlots,
    upcomingSessions,
    pastSessions,
    feedbackPending,
    stats: {
      openSlotsCount: openSlots.length,
      upcomingCount: upcomingSessions.length,
      completedCount: bookings.filter((b) => b.status === InterviewBookingStatus.COMPLETED).length,
      feedbackPendingCount: feedbackPending.length,
    },
  };
}

export async function cancelBooking(
  authUser: AuthUser,
  bookingId: string,
  input: CancelBookingInput,
) {
  const existing = await prisma.interviewBooking.findUnique({
    where: { id: bookingId },
    include: {
      slot: true,
      mentor: { select: { id: true, name: true } },
      student: { select: { id: true, name: true } },
    },
  });

  if (!existing) {
    throw new AppError('Interview booking not found', 404, 'BOOKING_NOT_FOUND');
  }

  const isParticipant =
    existing.studentId === authUser.id ||
    existing.mentorId === authUser.id ||
    authUser.role === Role.ADMIN;

  if (!isParticipant) {
    throw new AppError('You do not have permission to cancel this booking', 403, 'FORBIDDEN');
  }

  if (existing.status !== InterviewBookingStatus.BOOKED) {
    throw new AppError(
      'Only active booked interviews can be cancelled',
      400,
      'BOOKING_NOT_CANCELLABLE',
    );
  }

  const now = new Date();
  if (authUser.role !== Role.ADMIN && !canModifyBeforeCutoff(existing.slot.startTime, now)) {
    throw new AppError(
      `Cancellations must be made at least ${getInterviewCutoffHours()} hour(s) before the interview start time`,
      400,
      'CUTOFF_WINDOW_PASSED',
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.interviewBooking.update({
      where: { id: bookingId },
      data: {
        status: InterviewBookingStatus.CANCELLED,
        cancelReason: input.reason ?? null,
        cancelledById: authUser.id,
        cancelledAt: now,
      },
      include: {
        slot: true,
        mentor: { select: userSummarySelect },
        student: { select: studentSummarySelect },
        feedback: true,
      },
    });

    if (existing.slot.startTime.getTime() > now.getTime()) {
      await tx.interviewSlot.updateMany({
        where: { id: existing.slotId, status: InterviewSlotStatus.BOOKED },
        data: { status: InterviewSlotStatus.OPEN },
      });
    }

    return saved;
  });

  const recipientId = authUser.id === existing.studentId ? existing.mentorId : existing.studentId;
  const actorName =
    authUser.id === existing.studentId ? existing.student.name : existing.mentor.name;
  void notify(recipientId, {
    type: 'INTERVIEW',
    title: 'Mock Interview Cancelled',
    body: `${actorName} cancelled the mock interview scheduled for ${existing.slot.startTime.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}.`,
    link: '/interviews',
    metadata: { bookingId: updated.id },
  }).catch(() => {});

  return updated;
}

export async function rescheduleBooking(
  authUser: AuthUser,
  bookingId: string,
  input: RescheduleBookingInput,
) {
  const existing = await prisma.interviewBooking.findUnique({
    where: { id: bookingId },
    include: {
      slot: true,
      mentor: { select: { id: true, name: true } },
      student: { select: { id: true, name: true } },
    },
  });

  if (!existing) {
    throw new AppError('Interview booking not found', 404, 'BOOKING_NOT_FOUND');
  }

  const isParticipant =
    existing.studentId === authUser.id ||
    existing.mentorId === authUser.id ||
    authUser.role === Role.ADMIN;

  if (!isParticipant) {
    throw new AppError('You do not have permission to reschedule this booking', 403, 'FORBIDDEN');
  }

  if (existing.status !== InterviewBookingStatus.BOOKED) {
    throw new AppError(
      'Only active booked interviews can be rescheduled',
      400,
      'BOOKING_NOT_RESCHEDULABLE',
    );
  }

  if (existing.slotId === input.newSlotId) {
    throw new AppError('Please choose a different slot to reschedule', 400, 'SAME_SLOT_SELECTED');
  }

  const now = new Date();
  if (authUser.role !== Role.ADMIN && !canModifyBeforeCutoff(existing.slot.startTime, now)) {
    throw new AppError(
      `Rescheduling must be done at least ${getInterviewCutoffHours()} hour(s) before the interview start time`,
      400,
      'CUTOFF_WINDOW_PASSED',
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const newSlot = await tx.interviewSlot.findUnique({
      where: { id: input.newSlotId },
      include: { mentor: { select: { id: true, name: true, isActive: true } } },
    });

    if (!newSlot) {
      throw new AppError('Target interview slot not found', 404, 'SLOT_NOT_FOUND');
    }
    if (!newSlot.mentor.isActive) {
      throw new AppError('Target mentor account is inactive', 400, 'MENTOR_INACTIVE');
    }
    if (newSlot.status !== InterviewSlotStatus.OPEN) {
      throw new AppError(
        'Target slot is already booked or unavailable',
        409,
        'SLOT_ALREADY_BOOKED',
      );
    }
    if (newSlot.startTime.getTime() <= now.getTime()) {
      throw new AppError('Target slot must be in the future', 400, 'SLOT_EXPIRED');
    }

    const nextTopic = input.topic ?? existing.topic;
    if (!newSlot.topics.includes(nextTopic)) {
      throw new AppError(
        `Target slot does not support topic ${nextTopic}`,
        400,
        'TOPIC_NOT_SUPPORTED',
      );
    }

    const overlappingStudentBooking = await tx.interviewBooking.findFirst({
      where: {
        id: { not: bookingId },
        studentId: existing.studentId,
        status: InterviewBookingStatus.BOOKED,
        slot: {
          startTime: { lt: newSlot.endTime },
          endTime: { gt: newSlot.startTime },
        },
      },
      select: { id: true },
    });
    if (overlappingStudentBooking) {
      throw new AppError(
        'Student already has another interview scheduled during the target slot',
        409,
        'STUDENT_TIME_CONFLICT',
      );
    }

    const claimed = await tx.interviewSlot.updateMany({
      where: { id: newSlot.id, status: InterviewSlotStatus.OPEN },
      data: { status: InterviewSlotStatus.BOOKED },
    });
    if (claimed.count !== 1) {
      throw new AppError('Target slot was just booked by someone else', 409, 'SLOT_ALREADY_BOOKED');
    }

    if (existing.slot.startTime.getTime() > now.getTime()) {
      await tx.interviewSlot.updateMany({
        where: { id: existing.slotId, status: InterviewSlotStatus.BOOKED },
        data: { status: InterviewSlotStatus.OPEN },
      });
    }

    return tx.interviewBooking.update({
      where: { id: bookingId },
      data: {
        slotId: newSlot.id,
        mentorId: newSlot.mentorId,
        topic: nextTopic,
        meetingLink: newSlot.meetingLink ?? existing.meetingLink,
        ...(input.studentNotes !== undefined ? { studentNotes: input.studentNotes } : {}),
        reminderSentAt: null,
      },
      include: {
        slot: true,
        mentor: { select: userSummarySelect },
        student: { select: studentSummarySelect },
        feedback: true,
      },
    });
  });

  const recipientId = authUser.id === existing.studentId ? updated.mentorId : updated.studentId;
  void notify(recipientId, {
    type: 'INTERVIEW',
    title: 'Mock Interview Rescheduled',
    body: `Your mock interview has been rescheduled to ${updated.slot.startTime.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}.`,
    link: '/interviews',
    metadata: { bookingId: updated.id },
  }).catch(() => {});

  return updated;
}

export async function updateBookingByMentor(
  authUser: AuthUser,
  bookingId: string,
  input: UpdateBookingInput,
) {
  const existing = await prisma.interviewBooking.findUnique({
    where: { id: bookingId },
    include: { slot: true },
  });

  if (!existing) {
    throw new AppError('Interview booking not found', 404, 'BOOKING_NOT_FOUND');
  }
  if (existing.mentorId !== authUser.id && authUser.role !== Role.ADMIN) {
    throw new AppError(
      'Only the assigned mentor or admin can update this session',
      403,
      'FORBIDDEN',
    );
  }
  if (existing.status === InterviewBookingStatus.CANCELLED) {
    throw new AppError('Cancelled bookings cannot be modified', 400, 'BOOKING_CANCELLED');
  }

  const updated = await prisma.interviewBooking.update({
    where: { id: bookingId },
    data: {
      ...(input.meetingLink !== undefined ? { meetingLink: input.meetingLink } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
    },
    include: {
      slot: true,
      mentor: { select: userSummarySelect },
      student: { select: studentSummarySelect },
      feedback: true,
    },
  });

  if (input.meetingLink && input.meetingLink !== existing.meetingLink) {
    void notify(existing.studentId, {
      type: 'INTERVIEW',
      title: 'Meeting Link Updated',
      body: `${updated.mentor.name} added/updated the meeting link for your ${updated.topic.replace('_', ' ')} session.`,
      link: '/interviews',
      metadata: { bookingId: updated.id },
    }).catch(() => {});
  }

  return updated;
}

export async function submitFeedback(
  authUser: AuthUser,
  bookingId: string,
  input: SubmitFeedbackInput,
) {
  const booking = await prisma.interviewBooking.findUnique({
    where: { id: bookingId },
    include: {
      feedback: true,
      mentor: { select: { id: true, name: true } },
    },
  });

  if (!booking) {
    throw new AppError('Interview booking not found', 404, 'BOOKING_NOT_FOUND');
  }
  if (booking.mentorId !== authUser.id && authUser.role !== Role.ADMIN) {
    throw new AppError('Only the session mentor or admin can submit feedback', 403, 'FORBIDDEN');
  }
  if (booking.status === InterviewBookingStatus.CANCELLED) {
    throw new AppError('Cannot submit feedback for a cancelled booking', 400, 'BOOKING_CANCELLED');
  }

  const overallScore = computeOverallScore(input.communication, input.technical, input.confidence);

  const feedback = await prisma.$transaction(async (tx) => {
    if (booking.status === InterviewBookingStatus.BOOKED) {
      await tx.interviewBooking.update({
        where: { id: bookingId },
        data: { status: InterviewBookingStatus.COMPLETED },
      });
    }

    if (booking.feedback) {
      return tx.interviewFeedback.update({
        where: { bookingId },
        data: {
          communication: input.communication,
          technical: input.technical,
          confidence: input.confidence,
          overallScore,
          strengths: input.strengths ?? null,
          improvements: input.improvements ?? null,
          comments: input.comments,
        },
      });
    }

    return tx.interviewFeedback.create({
      data: {
        bookingId,
        mentorId: booking.mentorId,
        studentId: booking.studentId,
        communication: input.communication,
        technical: input.technical,
        confidence: input.confidence,
        overallScore,
        strengths: input.strengths ?? null,
        improvements: input.improvements ?? null,
        comments: input.comments,
      },
    });
  });

  void notify(booking.studentId, {
    type: 'INTERVIEW',
    title: 'Mock Interview Feedback Ready',
    body: `${booking.mentor.name} submitted feedback (${overallScore}/5) for your mock interview.`,
    link: '/interviews?tab=progress',
    metadata: { bookingId, feedbackId: feedback.id },
  }).catch(() => {});

  return feedback;
}

export async function getMyFeedbackProgress(authUser: AuthUser) {
  const items = await prisma.interviewFeedback.findMany({
    where: { studentId: authUser.id },
    include: {
      mentor: { select: userSummarySelect },
      booking: {
        select: {
          id: true,
          topic: true,
          slot: { select: { startTime: true, endTime: true, title: true } },
        },
      },
    },
    orderBy: { createdAt: 'asc' },
  });

  const count = items.length;
  const avg = (getter: (item: (typeof items)[number]) => number) =>
    count === 0
      ? 0
      : Number((items.reduce((sum, item) => sum + getter(item), 0) / count).toFixed(2));

  const latest = count > 0 ? items[count - 1] : null;
  const previous = count > 1 ? items[count - 2] : null;

  return {
    items: [...items].reverse(),
    timeline: items.map((item, idx) => ({
      index: idx + 1,
      id: item.id,
      date: item.booking.slot.startTime,
      topic: item.booking.topic,
      communication: item.communication,
      technical: item.technical,
      confidence: item.confidence,
      overallScore: item.overallScore,
    })),
    summary: {
      totalSessions: count,
      avgCommunication: avg((i) => i.communication),
      avgTechnical: avg((i) => i.technical),
      avgConfidence: avg((i) => i.confidence),
      avgOverall: avg((i) => i.overallScore),
      latestScore: latest?.overallScore ?? null,
      scoreDelta:
        latest && previous
          ? Number((latest.overallScore - previous.overallScore).toFixed(2))
          : null,
    },
  };
}

export async function sendUpcomingInterviewReminders(now = new Date()) {
  const leadMs = getInterviewReminderMinutes() * 60 * 1000;
  const windowEnd = new Date(now.getTime() + leadMs);

  const bookings = await prisma.interviewBooking.findMany({
    where: {
      status: InterviewBookingStatus.BOOKED,
      reminderSentAt: null,
      slot: {
        startTime: { gt: now, lte: windowEnd },
      },
    },
    include: {
      slot: true,
      mentor: { select: { id: true, name: true } },
      student: { select: { id: true, name: true } },
    },
  });

  let remindedCount = 0;
  for (const booking of bookings) {
    const minutesUntil = Math.max(
      1,
      Math.round((booking.slot.startTime.getTime() - now.getTime()) / (60 * 1000)),
    );
    await notify([booking.studentId, booking.mentorId], {
      type: 'INTERVIEW',
      title: 'Upcoming Mock Interview Reminder',
      body: `Your ${booking.topic.replace('_', ' ')} mock interview (${booking.student.name} & ${booking.mentor.name}) starts in ~${minutesUntil} min.`,
      link: '/interviews',
      metadata: { bookingId: booking.id },
    }).catch(() => {});

    await prisma.interviewBooking.update({
      where: { id: booking.id },
      data: { reminderSentAt: now },
    });
    remindedCount += 1;
  }

  return { remindedCount };
}

let interviewReminderTimer: NodeJS.Timeout | null = null;
export function startInterviewReminderCron(): void {
  if (interviewReminderTimer || process.env.NODE_ENV === 'test' || process.env.VITEST) return;
  interviewReminderTimer = setInterval(
    () => {
      void sendUpcomingInterviewReminders().catch((err) => {
        console.error('Interview reminder job error:', err);
      });
    },
    5 * 60 * 1000,
  );
}
