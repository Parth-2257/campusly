import { ComplaintCategory, ComplaintPriority, ComplaintStatus, Role } from '@prisma/client';
import { prisma } from '../../config/db.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import { HOSTEL_COMPLAINT_IMAGE_POLICY, persistUploadedFile } from '../../utils/storage.util.js';
import { notify } from '../notifications/notifications.service.js';
import { assertCanManageHostel, getManagedHostelIds } from '../hostel/hostel.shared.js';

export function getReopenWindowDays(): number {
  const raw = Number(process.env.COMPLAINT_REOPEN_WINDOW_DAYS ?? 7);
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 7;
}

export function canReopenComplaint(
  resolvedAt: Date | null | undefined,
  now: Date = new Date(),
  windowDays: number = getReopenWindowDays(),
): boolean {
  if (!resolvedAt) return false;
  const deadline = resolvedAt.getTime() + windowDays * 86_400_000;
  return now.getTime() <= deadline;
}

export async function createComplaint(
  actor: AuthUser,
  data: {
    category: ComplaintCategory;
    priority: ComplaintPriority;
    title: string;
    description: string;
  },
  files: Express.Multer.File[] = [],
) {
  const allocation = await prisma.hostelAllocation.findFirst({
    where: { studentId: actor.id, isActive: true },
    include: { hostel: { select: { id: true, name: true, wardenId: true } } },
  });
  if (!allocation) {
    throw new AppError(
      'You must be allocated to a hostel room to raise a complaint',
      400,
      'NO_ALLOCATION',
    );
  }

  const stored = await Promise.all(
    files.slice(0, 3).map((file) => persistUploadedFile(file, HOSTEL_COMPLAINT_IMAGE_POLICY)),
  );
  const photoKeys = stored.map((s) => s.url);

  const complaint = await prisma.$transaction(async (tx) => {
    const created = await tx.hostelComplaint.create({
      data: {
        hostelId: allocation.hostelId,
        roomId: allocation.roomId,
        studentId: actor.id,
        category: data.category,
        priority: data.priority,
        title: data.title,
        description: data.description,
        photoKey: photoKeys[0] ?? null,
        photoKeys,
        status: ComplaintStatus.SUBMITTED,
      },
      include: {
        hostel: { select: { id: true, name: true } },
        room: { select: { id: true, roomNumber: true } },
        timelines: { orderBy: { createdAt: 'asc' } },
      },
    });
    await tx.hostelComplaintTimeline.create({
      data: {
        complaintId: created.id,
        actorId: actor.id,
        fromStatus: null,
        toStatus: ComplaintStatus.SUBMITTED,
        note: 'Complaint submitted',
      },
    });
    return created;
  });

  if (allocation.hostel.wardenId) {
    void notify([allocation.hostel.wardenId], {
      type: 'HOSTEL_COMPLAINT',
      title: 'New Hostel Complaint',
      body: `[${data.priority}] ${data.title} (${data.category})`,
      link: '/hostelcomplaints',
      metadata: { complaintId: complaint.id },
    }).catch(() => {});
  }

  return complaint;
}

export async function listComplaints(
  actor: AuthUser,
  filters?: {
    hostelId?: string;
    status?: ComplaintStatus;
    category?: ComplaintCategory;
    priority?: ComplaintPriority;
  },
) {
  let scope: Record<string, unknown> = {};
  if (actor.role === Role.WARDEN) {
    const managedIds = await getManagedHostelIds(actor);
    scope = {
      hostelId: filters?.hostelId
        ? managedIds.includes(filters.hostelId)
          ? filters.hostelId
          : '__none__'
        : { in: managedIds },
    };
  } else if (actor.role === Role.ADMIN) {
    scope = filters?.hostelId ? { hostelId: filters.hostelId } : {};
  } else {
    scope = { studentId: actor.id };
  }

  return prisma.hostelComplaint.findMany({
    where: {
      ...scope,
      ...(filters?.status ? { status: filters.status } : {}),
      ...(filters?.category ? { category: filters.category } : {}),
      ...(filters?.priority ? { priority: filters.priority } : {}),
    },
    include: {
      hostel: { select: { id: true, name: true } },
      room: { select: { id: true, roomNumber: true } },
      student: { select: { id: true, name: true, rollNumber: true } },
      assignedTo: { select: { id: true, name: true } },
      comments: {
        include: { author: { select: { id: true, name: true, role: true } } },
        orderBy: { createdAt: 'asc' },
      },
      timelines: {
        include: { actor: { select: { id: true, name: true, role: true } } },
        orderBy: { createdAt: 'asc' },
      },
    },
    orderBy: { createdAt: 'desc' },
    take: 200,
  });
}

export async function getComplaintPhoto(actor: AuthUser, id: string, index: number) {
  const complaint = await prisma.hostelComplaint.findUnique({ where: { id } });
  if (!complaint) throw new AppError('Complaint not found', 404, 'COMPLAINT_NOT_FOUND');
  if (actor.role !== Role.ADMIN && actor.role !== Role.WARDEN && complaint.studentId !== actor.id) {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }
  if (actor.role === Role.WARDEN) {
    await assertCanManageHostel(actor, complaint.hostelId);
  }
  const keys =
    complaint.photoKeys.length > 0
      ? complaint.photoKeys
      : complaint.photoKey
        ? [complaint.photoKey]
        : [];
  const url = keys[index];
  if (!url) throw new AppError('Photo not found', 404, 'PHOTO_NOT_FOUND');
  return { url, name: `complaint-${id}-${index}.png`, mimeType: 'image/png' };
}

export async function assignComplaint(
  actor: AuthUser,
  id: string,
  data: {
    assignedToId?: string;
    assignedToName: string;
    expectedCompletionDate: Date;
    note?: string;
  },
) {
  const complaint = await prisma.hostelComplaint.findUnique({ where: { id } });
  if (!complaint) throw new AppError('Complaint not found', 404, 'COMPLAINT_NOT_FOUND');
  await assertCanManageHostel(actor, complaint.hostelId);

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.hostelComplaint.update({
      where: { id },
      data: {
        assignedToId: data.assignedToId,
        assignedToName: data.assignedToName,
        expectedCompletionDate: data.expectedCompletionDate,
        status: ComplaintStatus.ASSIGNED,
      },
    });
    await tx.hostelComplaintTimeline.create({
      data: {
        complaintId: id,
        actorId: actor.id,
        fromStatus: complaint.status,
        toStatus: ComplaintStatus.ASSIGNED,
        note:
          data.note ||
          `Assigned to ${data.assignedToName} (ETA: ${data.expectedCompletionDate.toISOString().slice(0, 10)})`,
      },
    });
    return row;
  });

  void notify([complaint.studentId], {
    type: 'HOSTEL_COMPLAINT',
    title: 'Complaint Assigned',
    body: `"${complaint.title}" has been assigned to ${data.assignedToName}.`,
    link: '/hostelcomplaints',
    metadata: { complaintId: id },
  }).catch(() => {});

  return updated;
}

export async function updateStatus(
  actor: AuthUser,
  id: string,
  data: { status: ComplaintStatus; note?: string; expectedCompletionDate?: Date },
) {
  const complaint = await prisma.hostelComplaint.findUnique({ where: { id } });
  if (!complaint) throw new AppError('Complaint not found', 404, 'COMPLAINT_NOT_FOUND');
  await assertCanManageHostel(actor, complaint.hostelId);

  const now = new Date();
  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.hostelComplaint.update({
      where: { id },
      data: {
        status: data.status,
        ...(data.expectedCompletionDate
          ? { expectedCompletionDate: data.expectedCompletionDate }
          : {}),
        ...(data.status === ComplaintStatus.RESOLVED ? { resolvedAt: now } : {}),
        ...(data.status === ComplaintStatus.CLOSED ? { closedAt: now } : {}),
      },
    });
    await tx.hostelComplaintTimeline.create({
      data: {
        complaintId: id,
        actorId: actor.id,
        fromStatus: complaint.status,
        toStatus: data.status,
        note: data.note || `Status updated to ${data.status}`,
      },
    });
    return row;
  });

  void notify([complaint.studentId], {
    type: 'HOSTEL_COMPLAINT',
    title: `Complaint ${data.status.replace(/_/g, ' ')}`,
    body: data.note || `"${complaint.title}" status is now ${data.status.replace(/_/g, ' ')}.`,
    link: '/hostelcomplaints',
    metadata: { complaintId: id, status: data.status },
  }).catch(() => {});

  return updated;
}

export async function confirmResolution(
  actor: AuthUser,
  id: string,
  data: { rating?: number; feedback?: string },
) {
  const complaint = await prisma.hostelComplaint.findUnique({ where: { id } });
  if (!complaint || complaint.studentId !== actor.id) {
    throw new AppError('Complaint not found', 404, 'COMPLAINT_NOT_FOUND');
  }
  if (complaint.status !== ComplaintStatus.RESOLVED) {
    throw new AppError('Only resolved complaints can be confirmed closed', 400, 'INVALID_STATUS');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.hostelComplaint.update({
      where: { id },
      data: {
        status: ComplaintStatus.CLOSED,
        closedAt: new Date(),
        ...(data.rating ? { rating: data.rating } : {}),
        ...(data.feedback ? { feedback: data.feedback } : {}),
      },
    });
    await tx.hostelComplaintTimeline.create({
      data: {
        complaintId: id,
        actorId: actor.id,
        fromStatus: ComplaintStatus.RESOLVED,
        toStatus: ComplaintStatus.CLOSED,
        note: data.feedback || 'Student confirmed resolution',
      },
    });
    return updated;
  });
}

export async function reopenComplaint(actor: AuthUser, id: string, reason: string) {
  const complaint = await prisma.hostelComplaint.findUnique({
    where: { id },
    include: { hostel: { select: { wardenId: true } } },
  });
  if (!complaint || complaint.studentId !== actor.id) {
    throw new AppError('Complaint not found', 404, 'COMPLAINT_NOT_FOUND');
  }
  if (complaint.status !== ComplaintStatus.RESOLVED) {
    throw new AppError('Only resolved complaints can be reopened', 400, 'INVALID_STATUS');
  }
  const windowDays = getReopenWindowDays();
  if (!canReopenComplaint(complaint.resolvedAt, new Date(), windowDays)) {
    throw new AppError(
      `Complaints can only be reopened within ${windowDays} days of resolution`,
      400,
      'REOPEN_WINDOW_EXPIRED',
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.hostelComplaint.update({
      where: { id },
      data: {
        status: ComplaintStatus.IN_PROGRESS,
        reopenCount: { increment: 1 },
        reopenedAt: new Date(),
      },
    });
    await tx.hostelComplaintTimeline.create({
      data: {
        complaintId: id,
        actorId: actor.id,
        fromStatus: ComplaintStatus.RESOLVED,
        toStatus: ComplaintStatus.IN_PROGRESS,
        note: `Reopened by student: ${reason}`,
      },
    });
    return row;
  });

  if (complaint.hostel.wardenId) {
    void notify([complaint.hostel.wardenId], {
      type: 'HOSTEL_COMPLAINT',
      title: 'Complaint Reopened',
      body: `"${complaint.title}" was reopened: ${reason}`,
      link: '/hostelcomplaints',
      metadata: { complaintId: id },
    }).catch(() => {});
  }

  return updated;
}

export async function addComment(actor: AuthUser, id: string, content: string) {
  const complaint = await prisma.hostelComplaint.findUnique({ where: { id } });
  if (!complaint) throw new AppError('Complaint not found', 404, 'COMPLAINT_NOT_FOUND');
  const isStaff = actor.role === Role.WARDEN || actor.role === Role.ADMIN;
  if (!isStaff && complaint.studentId !== actor.id) {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }
  if (actor.role === Role.WARDEN) {
    await assertCanManageHostel(actor, complaint.hostelId);
  }
  return prisma.hostelComplaintComment.create({
    data: { complaintId: id, authorId: actor.id, content },
    include: { author: { select: { id: true, name: true, role: true } } },
  });
}

export async function getSlaStats(actor: AuthUser) {
  if (actor.role !== Role.ADMIN && actor.role !== Role.WARDEN) {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }
  const managedIds = await getManagedHostelIds(actor);
  const scope = { hostelId: { in: managedIds } };
  const now = new Date();

  const [pendingByCategory, resolvedComplaints, overdueComplaints, totalPending] =
    await Promise.all([
      prisma.hostelComplaint.groupBy({
        by: ['category'],
        where: {
          ...scope,
          status: { notIn: [ComplaintStatus.RESOLVED, ComplaintStatus.CLOSED] },
        },
        _count: { _all: true },
      }),
      prisma.hostelComplaint.findMany({
        where: { ...scope, resolvedAt: { not: null } },
        select: { createdAt: true, resolvedAt: true },
      }),
      prisma.hostelComplaint.findMany({
        where: {
          ...scope,
          status: { notIn: [ComplaintStatus.RESOLVED, ComplaintStatus.CLOSED] },
          expectedCompletionDate: { lt: now },
        },
        include: {
          hostel: { select: { id: true, name: true } },
          room: { select: { roomNumber: true } },
        },
        orderBy: { expectedCompletionDate: 'asc' },
      }),
      prisma.hostelComplaint.count({
        where: {
          ...scope,
          status: { notIn: [ComplaintStatus.RESOLVED, ComplaintStatus.CLOSED] },
        },
      }),
    ]);

  const totalHours = resolvedComplaints.reduce((sum, c) => {
    if (!c.resolvedAt) return sum;
    return sum + Math.max(0, (c.resolvedAt.getTime() - c.createdAt.getTime()) / 3_600_000);
  }, 0);
  const avgResolutionHours =
    resolvedComplaints.length > 0
      ? Math.round((totalHours / resolvedComplaints.length) * 10) / 10
      : 0;

  return {
    totalPending,
    resolvedCount: resolvedComplaints.length,
    avgResolutionHours,
    overdueCount: overdueComplaints.length,
    reopenWindowDays: getReopenWindowDays(),
    pendingByCategory: pendingByCategory.map((row) => ({
      category: row.category,
      count: row._count._all,
    })),
    overdueComplaints,
  };
}
