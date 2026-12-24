import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ClubMemberRole, EventRegistrationStatus, EventStatus, Role } from '@prisma/client';

const mockTx = {
  event: {
    findUnique: vi.fn(),
  },
  eventRegistration: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    upsert: vi.fn(),
    update: vi.fn(),
  },
};

const mockPrisma = {
  club: {
    findUnique: vi.fn(),
  },
  clubMember: {
    findUnique: vi.fn(),
  },
  $transaction: vi.fn(async (cb: (tx: typeof mockTx) => Promise<unknown>) => cb(mockTx)),
};

const emitUserNotification = vi.fn();

vi.mock('../../config/db.js', () => ({ prisma: mockPrisma }));
vi.mock('../../config/socket.js', () => ({
  emitEventBroadcast: vi.fn(),
  emitUserNotification,
}));

const {
  assertCanCreateEvent,
  cancelEventRegistration,
  determineRegistrationAllocation,
  escapeCsvCell,
  registerForEvent,
} = await import('./events.service.js');

const student = { id: 'stu-1', email: 's1@campusly.local', role: Role.STUDENT };
const studentLeader = { id: 'stu-lead', email: 'lead@campusly.local', role: Role.STUDENT };
const teacher = { id: 'tch-1', email: 't1@campusly.local', role: Role.TEACHER };
const canteenStaff = { id: 'cnt-1', email: 'canteen@campusly.local', role: Role.CANTEEN_STAFF };

describe('events capacity & waitlist logic', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('allocates REGISTERED when below capacity and WAITLISTED with 1-based position when full', () => {
    expect(determineRegistrationAllocation(0, 50, 0)).toEqual({
      status: EventRegistrationStatus.REGISTERED,
      waitlistPosition: null,
    });
    expect(determineRegistrationAllocation(49, 50, 0)).toEqual({
      status: EventRegistrationStatus.REGISTERED,
      waitlistPosition: null,
    });
    expect(determineRegistrationAllocation(50, 50, 0)).toEqual({
      status: EventRegistrationStatus.WAITLISTED,
      waitlistPosition: 1,
    });
    expect(determineRegistrationAllocation(50, 50, 3)).toEqual({
      status: EventRegistrationStatus.WAITLISTED,
      waitlistPosition: 4,
    });
  });

  it('waitlists a new registration when capacity is already reached', async () => {
    mockTx.event.findUnique.mockResolvedValue({
      id: 'ev-1',
      title: 'Hackathon',
      capacity: 2,
      status: EventStatus.PUBLISHED,
      endTime: new Date(Date.now() + 86_400_000),
    });
    mockTx.eventRegistration.findUnique.mockResolvedValue(null);
    mockTx.eventRegistration.count
      .mockResolvedValueOnce(2) // registered
      .mockResolvedValueOnce(1); // waitlisted
    mockTx.eventRegistration.upsert.mockImplementation(
      async ({ create }: { create: Record<string, unknown> }) => ({
        id: 'reg-new',
        ...create,
      }),
    );

    const reg = await registerForEvent(student, 'ev-1');
    expect(reg.status).toBe(EventRegistrationStatus.WAITLISTED);
    expect(reg.waitlistPosition).toBe(2);
  });

  it('promotes the earliest waitlisted attendee and reindexes the queue when a confirmed attendee cancels', async () => {
    mockTx.event.findUnique.mockResolvedValue({ id: 'ev-1', title: 'Hackathon' });
    mockTx.eventRegistration.findUnique.mockResolvedValue({
      id: 'reg-1',
      eventId: 'ev-1',
      userId: 'stu-1',
      status: EventRegistrationStatus.REGISTERED,
    });
    mockTx.eventRegistration.update.mockResolvedValue({});
    mockTx.eventRegistration.findMany.mockResolvedValue([
      { id: 'reg-w1', userId: 'stu-2', waitlistPosition: 1 },
      { id: 'reg-w2', userId: 'stu-3', waitlistPosition: 2 },
    ]);

    const res = await cancelEventRegistration(student, 'ev-1');

    expect(res.promotedUserId).toBe('stu-2');
    expect(mockTx.eventRegistration.update).toHaveBeenCalledWith({
      where: { id: 'reg-w1' },
      data: { status: EventRegistrationStatus.REGISTERED, waitlistPosition: null },
    });
    expect(mockTx.eventRegistration.update).toHaveBeenCalledWith({
      where: { id: 'reg-w2' },
      data: { waitlistPosition: 1 },
    });
    expect(emitUserNotification).toHaveBeenCalledWith('stu-2', 'event:waitlist:promoted', {
      eventId: 'ev-1',
      title: 'Hackathon',
    });
  });

  it('prevents duplicate registration for an already registered or waitlisted user', async () => {
    mockTx.event.findUnique.mockResolvedValue({
      id: 'ev-1',
      title: 'Hackathon',
      capacity: 10,
      status: EventStatus.PUBLISHED,
      endTime: new Date(Date.now() + 86_400_000),
    });
    mockTx.eventRegistration.findUnique.mockResolvedValue({
      id: 'reg-1',
      status: EventRegistrationStatus.REGISTERED,
    });

    await expect(registerForEvent(student, 'ev-1')).rejects.toMatchObject({
      statusCode: 409,
      code: 'ALREADY_REGISTERED',
    });
  });
});

describe('events role permissions & CSV safety', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('allows teachers and club leaders (with clubId) to create events, and blocks regular students and canteen staff', async () => {
    await expect(assertCanCreateEvent(teacher, null)).resolves.toBeUndefined();
    await expect(assertCanCreateEvent(student, null)).rejects.toMatchObject({ statusCode: 403 });
    await expect(assertCanCreateEvent(canteenStaff, null)).rejects.toMatchObject({
      statusCode: 403,
    });

    mockPrisma.clubMember.findUnique.mockResolvedValue({ role: ClubMemberRole.LEADER });
    await expect(assertCanCreateEvent(studentLeader, 'club-1')).resolves.toBeUndefined();

    mockPrisma.clubMember.findUnique.mockResolvedValue({ role: ClubMemberRole.MEMBER });
    await expect(assertCanCreateEvent(student, 'club-1')).rejects.toMatchObject({
      statusCode: 403,
    });
  });

  it('escapes formula-like CSV cells safely', () => {
    expect(escapeCsvCell('=CMD()')).toBe("'=CMD()");
    expect(escapeCsvCell('Alice, Bob')).toBe('"Alice, Bob"');
  });
});
