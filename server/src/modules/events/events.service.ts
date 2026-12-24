import { ClubMemberRole, EventRegistrationStatus, EventStatus, Prisma, Role } from '@prisma/client';
import { prisma } from '../../config/db.js';
import { emitEventBroadcast, emitUserNotification } from '../../config/socket.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import {
  EVENT_BANNER_POLICY,
  persistUploadedFile,
  removeStoredFile,
} from '../../utils/storage.util.js';
import type {
  CheckInBodyInput,
  CreateEventInput,
  ListAttendeesQuery,
  ListEventsQuery,
  UpdateEventInput,
} from './events.validation.js';

export function determineRegistrationAllocation(
  registeredCount: number,
  capacity: number,
  currentWaitlistCount: number,
): { status: EventRegistrationStatus; waitlistPosition: number | null } {
  if (registeredCount < capacity) {
    return { status: EventRegistrationStatus.REGISTERED, waitlistPosition: null };
  }
  return {
    status: EventRegistrationStatus.WAITLISTED,
    waitlistPosition: currentWaitlistCount + 1,
  };
}

export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export async function assertCanCreateEvent(
  actor: Pick<AuthUser, 'id' | 'role'>,
  clubId?: string | null,
): Promise<void> {
  if (actor.role === Role.ADMIN || actor.role === Role.TEACHER) {
    if (clubId) {
      const club = await prisma.club.findUnique({ where: { id: clubId }, select: { id: true } });
      if (!club) throw new AppError('Club not found', 404, 'CLUB_NOT_FOUND');
    }
    return;
  }

  if (!clubId) {
    throw new AppError(
      'Only admins, teachers, or club leaders (with a club) can create events',
      403,
      'FORBIDDEN',
    );
  }

  const membership = await prisma.clubMember.findUnique({
    where: { clubId_userId: { clubId, userId: actor.id } },
    select: { role: true },
  });

  if (membership?.role !== ClubMemberRole.LEADER) {
    throw new AppError(
      'Only admins, teachers, or club leaders of this club can create events',
      403,
      'FORBIDDEN',
    );
  }
}

export async function assertCanManageEvent(
  actor: Pick<AuthUser, 'id' | 'role'>,
  event: { organizerId: string; clubId: string | null },
): Promise<void> {
  if (actor.role === Role.ADMIN || event.organizerId === actor.id) return;

  if (event.clubId) {
    const membership = await prisma.clubMember.findUnique({
      where: { clubId_userId: { clubId: event.clubId, userId: actor.id } },
      select: { role: true },
    });
    if (membership?.role === ClubMemberRole.LEADER) return;
  }

  throw new AppError(
    'Only event organizers, club leaders, or admins can manage this event',
    403,
    'FORBIDDEN',
  );
}

export async function getEventsMeta(actor: AuthUser) {
  const [events, clubs, ledMemberships] = await Promise.all([
    prisma.event.findMany({
      select: { category: true },
      distinct: ['category'],
      orderBy: { category: 'asc' },
    }),
    prisma.club.findMany({
      where: { isActive: true },
      select: { id: true, name: true, category: true },
      orderBy: { name: 'asc' },
    }),
    prisma.clubMember.findMany({
      where: { userId: actor.id, role: ClubMemberRole.LEADER },
      include: { club: { select: { id: true, name: true, isActive: true } } },
    }),
  ]);

  const ledClubs = ledMemberships
    .filter((m) => m.club.isActive)
    .map((m) => ({ id: m.club.id, name: m.club.name }));

  return {
    categories: events.map((e) => e.category),
    clubs,
    ledClubs,
    canCreate: actor.role === Role.ADMIN || actor.role === Role.TEACHER || ledClubs.length > 0,
  };
}

export async function getEventsDashboard(userId: string) {
  const now = new Date();
  const [upcomingEvents, myRegistrations] = await Promise.all([
    prisma.event.findMany({
      where: {
        status: EventStatus.PUBLISHED,
        endTime: { gte: now },
      },
      orderBy: { startTime: 'asc' },
      take: 5,
      include: {
        club: { select: { id: true, name: true } },
        registrations: {
          where: {
            status: {
              in: [EventRegistrationStatus.REGISTERED, EventRegistrationStatus.WAITLISTED],
            },
          },
          select: { userId: true, status: true, waitlistPosition: true },
        },
      },
    }),
    prisma.eventRegistration.findMany({
      where: {
        userId,
        status: { in: [EventRegistrationStatus.REGISTERED, EventRegistrationStatus.WAITLISTED] },
        event: {
          status: EventStatus.PUBLISHED,
          endTime: { gte: now },
        },
      },
      orderBy: { event: { startTime: 'asc' } },
      take: 5,
      include: {
        event: {
          select: {
            id: true,
            title: true,
            venue: true,
            startTime: true,
            endTime: true,
            category: true,
            club: { select: { id: true, name: true } },
          },
        },
      },
    }),
  ]);

  return {
    upcomingEvents: upcomingEvents.map((ev) => {
      const registeredCount = ev.registrations.filter(
        (r) => r.status === EventRegistrationStatus.REGISTERED,
      ).length;
      const myReg = ev.registrations.find((r) => r.userId === userId) ?? null;
      return {
        id: ev.id,
        title: ev.title,
        category: ev.category,
        venue: ev.venue,
        startTime: ev.startTime,
        endTime: ev.endTime,
        capacity: ev.capacity,
        registeredCount,
        club: ev.club,
        myRegistration: myReg,
      };
    }),
    myRegistrations: myRegistrations.map((reg) => ({
      id: reg.id,
      status: reg.status,
      waitlistPosition: reg.waitlistPosition,
      registeredAt: reg.registeredAt,
      event: reg.event,
    })),
  };
}

export async function listEvents(actor: AuthUser, query: ListEventsQuery) {
  const where: Prisma.EventWhereInput = {};
  if (query.status) {
    where.status = query.status;
  }
  if (query.category) {
    where.category = { equals: query.category, mode: 'insensitive' };
  }
  if (query.clubId) {
    where.clubId = query.clubId;
  }
  if (query.search) {
    where.OR = [
      { title: { contains: query.search, mode: 'insensitive' } },
      { description: { contains: query.search, mode: 'insensitive' } },
      { venue: { contains: query.search, mode: 'insensitive' } },
      { category: { contains: query.search, mode: 'insensitive' } },
    ];
  }
  if (query.dateFrom || query.dateTo) {
    where.startTime = {
      ...(query.dateFrom ? { gte: new Date(query.dateFrom) } : {}),
      ...(query.dateTo ? { lte: new Date(`${query.dateTo.slice(0, 10)}T23:59:59.999Z`) } : {}),
    };
  }

  const skip = (query.page - 1) * query.limit;

  const [total, events, ledClubRows] = await Promise.all([
    prisma.event.count({ where }),
    prisma.event.findMany({
      where,
      skip,
      take: query.limit,
      orderBy: [{ startTime: 'asc' }],
      include: {
        club: { select: { id: true, name: true, category: true } },
        organizer: { select: { id: true, name: true, role: true } },
        registrations: {
          where: {
            status: {
              in: [EventRegistrationStatus.REGISTERED, EventRegistrationStatus.WAITLISTED],
            },
          },
          select: {
            id: true,
            userId: true,
            status: true,
            waitlistPosition: true,
            checkedInAt: true,
          },
        },
      },
    }),
    prisma.clubMember.findMany({
      where: { userId: actor.id, role: ClubMemberRole.LEADER },
      select: { clubId: true },
    }),
  ]);

  const ledClubSet = new Set(ledClubRows.map((c) => c.clubId));

  return {
    items: events.map((ev) => {
      const registeredCount = ev.registrations.filter(
        (r) => r.status === EventRegistrationStatus.REGISTERED,
      ).length;
      const waitlistedCount = ev.registrations.filter(
        (r) => r.status === EventRegistrationStatus.WAITLISTED,
      ).length;
      const myReg = ev.registrations.find((r) => r.userId === actor.id) ?? null;
      const canManage =
        actor.role === Role.ADMIN ||
        ev.organizerId === actor.id ||
        (ev.clubId ? ledClubSet.has(ev.clubId) : false);

      return {
        id: ev.id,
        title: ev.title,
        description: ev.description,
        category: ev.category,
        venue: ev.venue,
        startTime: ev.startTime,
        endTime: ev.endTime,
        capacity: ev.capacity,
        status: ev.status,
        hasBanner: Boolean(ev.bannerUrl),
        bannerUrl: ev.bannerUrl ? `/api/v1/events/${ev.id}/banner` : null,
        club: ev.club,
        organizer: ev.organizer,
        registeredCount,
        waitlistedCount,
        seatsRemaining: Math.max(0, ev.capacity - registeredCount),
        myRegistration: myReg,
        canManage,
        createdAt: ev.createdAt,
        updatedAt: ev.updatedAt,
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

export async function getEventDetail(actor: AuthUser, eventId: string) {
  const ev = await prisma.event.findUnique({
    where: { id: eventId },
    include: {
      club: { select: { id: true, name: true, category: true } },
      organizer: { select: { id: true, name: true, role: true } },
      registrations: {
        where: {
          status: { in: [EventRegistrationStatus.REGISTERED, EventRegistrationStatus.WAITLISTED] },
        },
        select: { id: true, userId: true, status: true, waitlistPosition: true, checkedInAt: true },
      },
    },
  });

  if (!ev) {
    throw new AppError('Event not found', 404, 'EVENT_NOT_FOUND');
  }

  let isLeader = false;
  if (ev.clubId) {
    const m = await prisma.clubMember.findUnique({
      where: { clubId_userId: { clubId: ev.clubId, userId: actor.id } },
      select: { role: true },
    });
    isLeader = m?.role === ClubMemberRole.LEADER;
  }

  const registeredCount = ev.registrations.filter(
    (r) => r.status === EventRegistrationStatus.REGISTERED,
  ).length;
  const waitlistedCount = ev.registrations.filter(
    (r) => r.status === EventRegistrationStatus.WAITLISTED,
  ).length;
  const myReg = ev.registrations.find((r) => r.userId === actor.id) ?? null;

  return {
    id: ev.id,
    title: ev.title,
    description: ev.description,
    category: ev.category,
    venue: ev.venue,
    startTime: ev.startTime,
    endTime: ev.endTime,
    capacity: ev.capacity,
    status: ev.status,
    hasBanner: Boolean(ev.bannerUrl),
    bannerUrl: ev.bannerUrl ? `/api/v1/events/${ev.id}/banner` : null,
    club: ev.club,
    organizer: ev.organizer,
    registeredCount,
    waitlistedCount,
    seatsRemaining: Math.max(0, ev.capacity - registeredCount),
    myRegistration: myReg,
    canManage: actor.role === Role.ADMIN || ev.organizerId === actor.id || isLeader,
    createdAt: ev.createdAt,
    updatedAt: ev.updatedAt,
  };
}

export async function getEventBanner(eventId: string) {
  const ev = await prisma.event.findUnique({
    where: { id: eventId },
    select: { bannerUrl: true, bannerName: true, bannerMimeType: true },
  });
  if (!ev || !ev.bannerUrl) {
    throw new AppError('Event banner not found', 404, 'BANNER_NOT_FOUND');
  }
  return {
    url: ev.bannerUrl,
    name: ev.bannerName ?? 'event-banner.png',
    mimeType: ev.bannerMimeType ?? 'image/png',
  };
}

export async function createEvent(
  actor: AuthUser,
  input: CreateEventInput,
  file?: Express.Multer.File,
) {
  await assertCanCreateEvent(actor, input.clubId);

  const stored = file ? await persistUploadedFile(file, EVENT_BANNER_POLICY) : null;

  try {
    const ev = await prisma.event.create({
      data: {
        title: input.title,
        description: input.description,
        category: input.category,
        venue: input.venue,
        startTime: input.startTime,
        endTime: input.endTime,
        capacity: input.capacity,
        clubId: input.clubId ?? null,
        organizerId: actor.id,
        bannerUrl: stored?.url,
        bannerName: stored?.name,
        bannerMimeType: stored?.mimeType,
        bannerSize: stored?.size,
      },
      include: {
        club: { select: { id: true, name: true } },
        organizer: { select: { id: true, name: true, role: true } },
      },
    });

    emitEventBroadcast('event:published', {
      eventId: ev.id,
      title: ev.title,
      venue: ev.venue,
      startTime: ev.startTime,
      clubName: ev.club?.name ?? null,
    });

    return {
      ...ev,
      hasBanner: Boolean(ev.bannerUrl),
      bannerUrl: ev.bannerUrl ? `/api/v1/events/${ev.id}/banner` : null,
      registeredCount: 0,
      waitlistedCount: 0,
      seatsRemaining: ev.capacity,
      canManage: true,
    };
  } catch (err) {
    if (stored) await removeStoredFile(stored.url);
    throw err;
  }
}

export async function updateEvent(
  actor: AuthUser,
  eventId: string,
  input: UpdateEventInput,
  file?: Express.Multer.File,
) {
  const existing = await prisma.event.findUnique({ where: { id: eventId } });
  if (!existing) {
    throw new AppError('Event not found', 404, 'EVENT_NOT_FOUND');
  }
  await assertCanManageEvent(actor, existing);

  const nextStart = input.startTime ?? existing.startTime;
  const nextEnd = input.endTime ?? existing.endTime;
  if (nextEnd <= nextStart) {
    throw new AppError('End time must be after start time', 400, 'INVALID_TIME_RANGE');
  }

  if (input.clubId) {
    await assertCanCreateEvent(actor, input.clubId);
  }

  const stored = file ? await persistUploadedFile(file, EVENT_BANNER_POLICY) : null;
  const oldBannerUrl = existing.bannerUrl;

  try {
    const promotedUsers: string[] = [];

    const updated = await prisma.$transaction(async (tx) => {
      const ev = await tx.event.update({
        where: { id: eventId },
        data: {
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.category !== undefined ? { category: input.category } : {}),
          ...(input.venue !== undefined ? { venue: input.venue } : {}),
          ...(input.startTime !== undefined ? { startTime: input.startTime } : {}),
          ...(input.endTime !== undefined ? { endTime: input.endTime } : {}),
          ...(input.capacity !== undefined ? { capacity: input.capacity } : {}),
          ...(input.clubId !== undefined ? { clubId: input.clubId } : {}),
          ...(stored
            ? {
                bannerUrl: stored.url,
                bannerName: stored.name,
                bannerMimeType: stored.mimeType,
                bannerSize: stored.size,
              }
            : {}),
        },
        include: {
          club: { select: { id: true, name: true } },
          organizer: { select: { id: true, name: true, role: true } },
        },
      });

      // If capacity increased, promote waitlisted users up to available seats
      if (input.capacity !== undefined && input.capacity > existing.capacity) {
        const registeredCount = await tx.eventRegistration.count({
          where: { eventId, status: EventRegistrationStatus.REGISTERED },
        });
        const availableSeats = Math.max(0, ev.capacity - registeredCount);
        if (availableSeats > 0) {
          const waitlisted = await tx.eventRegistration.findMany({
            where: { eventId, status: EventRegistrationStatus.WAITLISTED },
            orderBy: [{ waitlistPosition: 'asc' }, { registeredAt: 'asc' }],
          });
          const toPromote = waitlisted.slice(0, availableSeats);
          const remaining = waitlisted.slice(availableSeats);

          for (const reg of toPromote) {
            await tx.eventRegistration.update({
              where: { id: reg.id },
              data: { status: EventRegistrationStatus.REGISTERED, waitlistPosition: null },
            });
            promotedUsers.push(reg.userId);
          }

          for (let idx = 0; idx < remaining.length; idx += 1) {
            await tx.eventRegistration.update({
              where: { id: remaining[idx].id },
              data: { waitlistPosition: idx + 1 },
            });
          }
        }
      }

      return ev;
    });

    if (stored && oldBannerUrl) {
      await removeStoredFile(oldBannerUrl);
    }

    emitEventBroadcast('event:updated', {
      eventId: updated.id,
      title: updated.title,
      venue: updated.venue,
      startTime: updated.startTime,
    });

    for (const userId of promotedUsers) {
      emitUserNotification(userId, 'event:waitlist:promoted', {
        eventId: updated.id,
        title: updated.title,
      });
    }

    return updated;
  } catch (err) {
    if (stored) await removeStoredFile(stored.url);
    throw err;
  }
}

export async function cancelEvent(actor: AuthUser, eventId: string) {
  const existing = await prisma.event.findUnique({
    where: { id: eventId },
    include: {
      registrations: {
        where: {
          status: { in: [EventRegistrationStatus.REGISTERED, EventRegistrationStatus.WAITLISTED] },
        },
        select: { userId: true },
      },
    },
  });
  if (!existing) {
    throw new AppError('Event not found', 404, 'EVENT_NOT_FOUND');
  }
  await assertCanManageEvent(actor, existing);

  if (existing.status === EventStatus.CANCELLED) {
    return existing;
  }

  const cancelled = await prisma.event.update({
    where: { id: eventId },
    data: { status: EventStatus.CANCELLED },
  });

  emitEventBroadcast('event:cancelled', {
    eventId: cancelled.id,
    title: cancelled.title,
  });

  for (const reg of existing.registrations) {
    emitUserNotification(reg.userId, 'event:cancelled', {
      eventId: cancelled.id,
      title: cancelled.title,
    });
  }

  return cancelled;
}

export async function registerForEvent(actor: AuthUser, eventId: string) {
  return prisma.$transaction(async (tx) => {
    const event = await tx.event.findUnique({
      where: { id: eventId },
      select: { id: true, title: true, capacity: true, status: true, endTime: true },
    });

    if (!event) {
      throw new AppError('Event not found', 404, 'EVENT_NOT_FOUND');
    }
    if (event.status === EventStatus.CANCELLED) {
      throw new AppError('Cannot register for a cancelled event', 400, 'EVENT_CANCELLED');
    }
    if (event.endTime < new Date()) {
      throw new AppError('This event has already ended', 400, 'EVENT_ENDED');
    }

    const existingReg = await tx.eventRegistration.findUnique({
      where: { eventId_userId: { eventId, userId: actor.id } },
    });

    if (
      existingReg &&
      (existingReg.status === EventRegistrationStatus.REGISTERED ||
        existingReg.status === EventRegistrationStatus.WAITLISTED)
    ) {
      throw new AppError('You are already registered for this event', 409, 'ALREADY_REGISTERED');
    }

    const [registeredCount, waitlistedCount] = await Promise.all([
      tx.eventRegistration.count({
        where: { eventId, status: EventRegistrationStatus.REGISTERED },
      }),
      tx.eventRegistration.count({
        where: { eventId, status: EventRegistrationStatus.WAITLISTED },
      }),
    ]);

    const allocation = determineRegistrationAllocation(
      registeredCount,
      event.capacity,
      waitlistedCount,
    );

    return tx.eventRegistration.upsert({
      where: { eventId_userId: { eventId, userId: actor.id } },
      update: {
        status: allocation.status,
        waitlistPosition: allocation.waitlistPosition,
        checkedInAt: null,
        checkedInById: null,
        registeredAt: new Date(),
      },
      create: {
        eventId,
        userId: actor.id,
        status: allocation.status,
        waitlistPosition: allocation.waitlistPosition,
      },
    });
  });
}

export async function cancelEventRegistration(actor: AuthUser, eventId: string) {
  const result = await prisma.$transaction(async (tx) => {
    const event = await tx.event.findUnique({
      where: { id: eventId },
      select: { id: true, title: true },
    });
    if (!event) {
      throw new AppError('Event not found', 404, 'EVENT_NOT_FOUND');
    }

    const registration = await tx.eventRegistration.findUnique({
      where: { eventId_userId: { eventId, userId: actor.id } },
    });

    if (!registration || registration.status === EventRegistrationStatus.CANCELLED) {
      throw new AppError('Active registration not found', 404, 'REGISTRATION_NOT_FOUND');
    }

    const wasRegistered = registration.status === EventRegistrationStatus.REGISTERED;

    await tx.eventRegistration.update({
      where: { id: registration.id },
      data: {
        status: EventRegistrationStatus.CANCELLED,
        waitlistPosition: null,
        checkedInAt: null,
        checkedInById: null,
      },
    });

    let promotedUserId: string | null = null;

    if (wasRegistered) {
      const waitlisted = await tx.eventRegistration.findMany({
        where: { eventId, status: EventRegistrationStatus.WAITLISTED },
        orderBy: [{ waitlistPosition: 'asc' }, { registeredAt: 'asc' }],
      });

      if (waitlisted.length > 0) {
        const [first, ...rest] = waitlisted;
        await tx.eventRegistration.update({
          where: { id: first.id },
          data: { status: EventRegistrationStatus.REGISTERED, waitlistPosition: null },
        });
        promotedUserId = first.userId;

        for (let idx = 0; idx < rest.length; idx += 1) {
          await tx.eventRegistration.update({
            where: { id: rest[idx].id },
            data: { waitlistPosition: idx + 1 },
          });
        }
      }
    } else {
      // Re-index remaining waitlisted registrations
      const remaining = await tx.eventRegistration.findMany({
        where: { eventId, status: EventRegistrationStatus.WAITLISTED },
        orderBy: [{ waitlistPosition: 'asc' }, { registeredAt: 'asc' }],
      });
      for (let idx = 0; idx < remaining.length; idx += 1) {
        await tx.eventRegistration.update({
          where: { id: remaining[idx].id },
          data: { waitlistPosition: idx + 1 },
        });
      }
    }

    return { event, promotedUserId };
  });

  if (result.promotedUserId) {
    emitUserNotification(result.promotedUserId, 'event:waitlist:promoted', {
      eventId: result.event.id,
      title: result.event.title,
    });
  }

  return {
    eventId,
    cancelled: true,
    promotedUserId: result.promotedUserId,
  };
}

export async function listEventAttendees(
  actor: AuthUser,
  eventId: string,
  query: ListAttendeesQuery,
) {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { id: true, title: true, organizerId: true, clubId: true, capacity: true },
  });
  if (!event) {
    throw new AppError('Event not found', 404, 'EVENT_NOT_FOUND');
  }
  await assertCanManageEvent(actor, event);

  const where: Prisma.EventRegistrationWhereInput = { eventId };
  if (query.status) {
    where.status = query.status;
  }
  if (query.search) {
    where.user = {
      OR: [
        { name: { contains: query.search, mode: 'insensitive' } },
        { email: { contains: query.search, mode: 'insensitive' } },
        { rollNumber: { contains: query.search, mode: 'insensitive' } },
      ],
    };
  }

  const registrations = await prisma.eventRegistration.findMany({
    where,
    orderBy: [{ status: 'asc' }, { waitlistPosition: 'asc' }, { registeredAt: 'asc' }],
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          rollNumber: true,
          semester: true,
          section: true,
          department: { select: { id: true, code: true, name: true } },
        },
      },
      checkedInBy: { select: { id: true, name: true } },
    },
  });

  return {
    event: { id: event.id, title: event.title, capacity: event.capacity },
    attendees: registrations,
  };
}

export async function exportEventAttendeesCsv(actor: AuthUser, eventId: string) {
  const { event, attendees } = await listEventAttendees(actor, eventId, {});

  const headers = [
    'Name',
    'Email',
    'Role',
    'Department',
    'Roll Number',
    'Status',
    'Waitlist Position',
    'Checked In',
    'Checked In At',
    'Registered At',
  ];

  const rows = attendees.map((a) => [
    a.user.name,
    a.user.email,
    a.user.role,
    a.user.department ? `${a.user.department.code} - ${a.user.department.name}` : '',
    a.user.rollNumber ?? '',
    a.status,
    a.waitlistPosition ?? '',
    a.checkedInAt ? 'Yes' : 'No',
    a.checkedInAt ? a.checkedInAt.toISOString() : '',
    a.registeredAt.toISOString(),
  ]);

  const csvLines = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(','));
  return {
    filename: `event-${event.id}-attendees.csv`,
    csv: csvLines.join('\n'),
  };
}

export async function checkInAttendee(
  actor: AuthUser,
  eventId: string,
  registrationId: string,
  input: CheckInBodyInput,
) {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { id: true, organizerId: true, clubId: true },
  });
  if (!event) {
    throw new AppError('Event not found', 404, 'EVENT_NOT_FOUND');
  }
  await assertCanManageEvent(actor, event);

  const registration = await prisma.eventRegistration.findUnique({
    where: { id: registrationId },
  });
  if (!registration || registration.eventId !== eventId) {
    throw new AppError('Registration not found for this event', 404, 'REGISTRATION_NOT_FOUND');
  }
  if (registration.status !== EventRegistrationStatus.REGISTERED) {
    throw new AppError(
      'Only confirmed (REGISTERED) attendees can be checked in',
      400,
      'NOT_REGISTERED_ATTENDEE',
    );
  }

  return prisma.eventRegistration.update({
    where: { id: registrationId },
    data: input.checkedIn
      ? { checkedInAt: new Date(), checkedInById: actor.id }
      : { checkedInAt: null, checkedInById: null },
    include: {
      user: { select: { id: true, name: true, email: true, rollNumber: true } },
    },
  });
}
