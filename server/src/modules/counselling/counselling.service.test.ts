import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CounsellingBookingStatus, CounsellingMode, CounsellingTopic, Role } from '@prisma/client';

const mockPrisma = {
  user: {
    findUnique: vi.fn(),
  },
  counsellingAvailability: {
    findFirst: vi.fn(),
  },
  counsellingBooking: {
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  counsellingSessionNote: {
    findUnique: vi.fn(),
    upsert: vi.fn(),
  },
  wellbeingCheckIn: {
    findMany: vi.fn(),
  },
  $transaction: vi.fn(async (cb: (tx: typeof mockPrisma) => Promise<unknown>) => cb(mockPrisma)),
};

const mockNotify = vi.fn<
  (
    userIds: string | string[],
    payload: { type: string; title: string; body: string },
  ) => Promise<{
    createdCount: number;
    pushedCount: number;
  }>
>(async () => ({ createdCount: 1, pushedCount: 0 }));

vi.mock('../../config/db.js', () => ({ prisma: mockPrisma }));
vi.mock('../notifications/notifications.service.js', () => ({ notify: mockNotify }));

const {
  bookSlot,
  cancelBooking,
  getSessionNote,
  listCounsellorDashboard,
  listMyWellbeingCheckIns,
  sendUpcomingCounsellingReminders,
  upsertSessionNote,
} = await import('./counselling.service.js');

const student = { id: 'stu-1', email: 's1@campusly.local', role: Role.STUDENT };
const counsellor = { id: 'cns-1', email: 'c1@campusly.local', role: Role.COUNSELLOR };
const otherCounsellor = { id: 'cns-2', email: 'c2@campusly.local', role: Role.COUNSELLOR };
const admin = { id: 'adm-1', email: 'admin@campusly.local', role: Role.ADMIN };

describe('counselling confidentiality, double-booking, and cut-off rules', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('prevents double-booking of an overlapping counsellor slot', async () => {
    const start = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
    const end = new Date(Date.now() + 49 * 60 * 60 * 1000).toISOString();

    mockPrisma.user.findUnique.mockResolvedValue({
      id: counsellor.id,
      name: 'Dr. Meera',
      role: Role.COUNSELLOR,
      isActive: true,
    });
    mockPrisma.counsellingAvailability.findFirst.mockResolvedValue(null);
    mockPrisma.counsellingBooking.findFirst.mockResolvedValue({ id: 'existing-booking' });

    await expect(
      bookSlot(student, {
        counsellorId: counsellor.id,
        startTime: start,
        endTime: end,
        topic: CounsellingTopic.STRESS,
        mode: CounsellingMode.ONLINE,
        studentNote: 'Very sensitive personal note',
      }),
    ).rejects.toMatchObject({ statusCode: 409, code: 'SLOT_ALREADY_BOOKED' });
  });

  it('blocks admins and other counsellors from reading or writing private session notes', async () => {
    mockPrisma.counsellingBooking.findUnique.mockResolvedValue({
      id: 'bk-1',
      counsellorId: counsellor.id,
    });

    await expect(getSessionNote(admin, 'bk-1')).rejects.toMatchObject({
      statusCode: 403,
      code: 'CONFIDENTIAL_ACCESS_DENIED',
    });
    await expect(getSessionNote(otherCounsellor, 'bk-1')).rejects.toMatchObject({
      statusCode: 403,
      code: 'CONFIDENTIAL_ACCESS_DENIED',
    });
    await expect(
      upsertSessionNote(admin, 'bk-1', { content: 'Trying to snoop', followUpRecommended: false }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'CONFIDENTIAL_ACCESS_DENIED' });

    await expect(listCounsellorDashboard(admin)).rejects.toMatchObject({
      statusCode: 403,
      code: 'CONFIDENTIAL_ACCESS_DENIED',
    });
    await expect(listMyWellbeingCheckIns(admin)).rejects.toMatchObject({
      statusCode: 403,
      code: 'CONFIDENTIAL_ACCESS_DENIED',
    });
    await expect(listMyWellbeingCheckIns(counsellor)).rejects.toMatchObject({
      statusCode: 403,
      code: 'CONFIDENTIAL_ACCESS_DENIED',
    });

    mockPrisma.counsellingSessionNote.findUnique.mockResolvedValue({
      id: 'sn-1',
      bookingId: 'bk-1',
      content: 'Private counselling observation',
    });
    const note = await getSessionNote(counsellor, 'bk-1');
    expect(note?.content).toBe('Private counselling observation');
  });

  it('blocks student cancellation after the cut-off time', async () => {
    mockPrisma.counsellingBooking.findUnique.mockResolvedValue({
      id: 'bk-soon',
      studentId: student.id,
      counsellorId: counsellor.id,
      status: CounsellingBookingStatus.BOOKED,
      startTime: new Date(Date.now() + 30 * 60 * 1000), // 30m away (< 2h default cutoff)
    });

    await expect(cancelBooking(student, 'bk-soon')).rejects.toMatchObject({
      statusCode: 400,
      code: 'CUTOFF_PASSED',
    });
  });

  it('sends generic reminders without leaking topic or sensitive notes', async () => {
    mockPrisma.counsellingBooking.findMany.mockResolvedValue([
      {
        id: 'bk-rem-1',
        studentId: student.id,
        counsellorId: counsellor.id,
        startTime: new Date(Date.now() + 30 * 60 * 1000),
      },
    ]);
    mockPrisma.counsellingBooking.update.mockResolvedValue({});

    const res = await sendUpcomingCounsellingReminders(new Date());
    expect(res.remindedCount).toBe(1);
    const payload = mockNotify.mock.calls[0][1];
    expect(payload.body).toBe('You have an upcoming counselling session starting soon.');
    expect(JSON.stringify(payload).toLowerCase()).not.toContain('stress');
  });
});
