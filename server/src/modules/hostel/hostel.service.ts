import { ComplaintStatus, HostelRoomStatus, OutpassStatus, RoomChangeStatus } from '@prisma/client';
import { prisma } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';
import { notify } from '../notifications/notifications.service.js';

export function assertRoomHasCapacity(
  activeOccupants: number,
  capacity: number,
  status: HostelRoomStatus,
) {
  if (status === HostelRoomStatus.MAINTENANCE) {
    throw new AppError('Room is under maintenance', 400);
  }
  if (activeOccupants >= capacity) {
    throw new AppError('Room is already at full capacity', 400);
  }
}

export function canReviewOutpass(currentStatus: OutpassStatus): boolean {
  return currentStatus === OutpassStatus.PENDING;
}

export async function listHostels() {
  return prisma.hostel.findMany({
    include: {
      warden: { select: { id: true, name: true, email: true } },
      _count: { select: { floors: true, rooms: true, allocations: { where: { isActive: true } } } },
    },
    orderBy: { name: 'asc' },
  });
}

export async function createHostel(data: {
  name: string;
  type: 'BOYS' | 'GIRLS' | 'COED';
  wardenId?: string;
  rules?: string;
}) {
  return prisma.hostel.create({ data });
}

export async function createFloor(data: { hostelId: string; floorNumber: number; name?: string }) {
  return prisma.hostelFloor.create({ data });
}

export async function createRoom(data: {
  hostelId: string;
  floorId: string;
  roomNumber: string;
  capacity: number;
  type: string;
  status: HostelRoomStatus;
}) {
  return prisma.$transaction(async (tx) => {
    const room = await tx.hostelRoom.create({ data });
    const beds = Array.from({ length: data.capacity }, (_, i) => ({
      roomId: room.id,
      bedNumber: `B${i + 1}`,
    }));
    await tx.hostelBed.createMany({ data: beds });
    return tx.hostelRoom.findUnique({ where: { id: room.id }, include: { beds: true } });
  });
}

export async function listRooms(hostelId?: string) {
  return prisma.hostelRoom.findMany({
    where: hostelId ? { hostelId } : undefined,
    include: {
      floor: true,
      beds: true,
      _count: { select: { allocations: { where: { isActive: true } } } },
    },
    orderBy: { roomNumber: 'asc' },
  });
}

export async function allocateStudent(data: {
  hostelId: string;
  roomId: string;
  bedId?: string;
  studentId: string;
}) {
  const room = await prisma.hostelRoom.findUnique({
    where: { id: data.roomId },
    include: { hostel: true },
  });
  if (!room || room.hostelId !== data.hostelId) {
    throw new AppError('Room not found in specified hostel', 404);
  }

  const activeOccupants = await prisma.hostelAllocation.count({
    where: { roomId: data.roomId, isActive: true },
  });
  assertRoomHasCapacity(activeOccupants, room.capacity, room.status);

  const existingActive = await prisma.hostelAllocation.findFirst({
    where: { studentId: data.studentId, isActive: true },
  });
  if (existingActive) {
    throw new AppError(
      'Student already has an active room allocation. Vacate or transfer instead.',
      409,
    );
  }

  if (data.bedId) {
    const bed = await prisma.hostelBed.findUnique({ where: { id: data.bedId } });
    if (!bed || bed.roomId !== data.roomId || bed.isOccupied) {
      throw new AppError('Selected bed is unavailable', 400);
    }
  }

  return prisma.$transaction(async (tx) => {
    const allocation = await tx.hostelAllocation.create({
      data: {
        hostelId: data.hostelId,
        roomId: data.roomId,
        bedId: data.bedId,
        studentId: data.studentId,
      },
      include: {
        hostel: true,
        room: true,
        bed: true,
        student: { select: { id: true, name: true, email: true } },
      },
    });

    if (data.bedId) {
      await tx.hostelBed.update({ where: { id: data.bedId }, data: { isOccupied: true } });
    }
    if (activeOccupants + 1 >= room.capacity) {
      await tx.hostelRoom.update({
        where: { id: room.id },
        data: { status: HostelRoomStatus.FULL },
      });
    }
    return allocation;
  });
}

export async function vacateStudent(allocationId: string) {
  const allocation = await prisma.hostelAllocation.findUnique({ where: { id: allocationId } });
  if (!allocation || !allocation.isActive) {
    throw new AppError('Active allocation not found', 404);
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.hostelAllocation.update({
      where: { id: allocationId },
      data: { isActive: false, vacatedAt: new Date() },
    });
    if (allocation.bedId) {
      await tx.hostelBed.update({ where: { id: allocation.bedId }, data: { isOccupied: false } });
    }
    await tx.hostelRoom.update({
      where: { id: allocation.roomId },
      data: { status: HostelRoomStatus.AVAILABLE },
    });
    return updated;
  });
}

export async function getMyHostel(studentId: string) {
  const allocation = await prisma.hostelAllocation.findFirst({
    where: { studentId, isActive: true },
    include: {
      hostel: { include: { warden: { select: { id: true, name: true, email: true } } } },
      room: true,
      bed: true,
    },
  });

  if (!allocation) {
    return { allocation: null, roommates: [], announcements: [], messMenu: [] };
  }

  const [roommates, announcements, messMenu] = await Promise.all([
    prisma.hostelAllocation.findMany({
      where: { roomId: allocation.roomId, isActive: true, studentId: { not: studentId } },
      include: {
        student: { select: { id: true, name: true, email: true, rollNumber: true, phone: true } },
      },
    }),
    prisma.hostelAnnouncement.findMany({
      where: { hostelId: allocation.hostelId },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
    prisma.hostelMessMenu.findMany({
      where: { hostelId: allocation.hostelId },
    }),
  ]);

  return {
    allocation,
    roommates: roommates.map((r) => r.student),
    announcements,
    messMenu,
  };
}

export async function requestRoomChange(
  studentId: string,
  data: { requestedRoomId?: string; reason: string },
) {
  const allocation = await prisma.hostelAllocation.findFirst({
    where: { studentId, isActive: true },
  });
  if (!allocation) throw new AppError('You do not have an active room allocation', 400);

  return prisma.hostelRoomChangeRequest.create({
    data: {
      studentId,
      currentRoomId: allocation.roomId,
      requestedRoomId: data.requestedRoomId,
      reason: data.reason,
    },
  });
}

export async function reviewRoomChange(
  id: string,
  reviewerId: string,
  status: 'APPROVED' | 'REJECTED',
  reviewReason?: string,
) {
  const req = await prisma.hostelRoomChangeRequest.findUnique({ where: { id } });
  if (!req || req.status !== RoomChangeStatus.PENDING) {
    throw new AppError('Pending room change request not found', 400);
  }
  return prisma.hostelRoomChangeRequest.update({
    where: { id },
    data: { status, reviewReason, reviewedById: reviewerId },
  });
}

export async function createComplaint(
  studentId: string,
  data: {
    category: 'ELECTRICITY' | 'WATER' | 'CLEANING' | 'WIFI' | 'OTHER';
    priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
    title: string;
    description: string;
    photoKey?: string;
  },
) {
  const allocation = await prisma.hostelAllocation.findFirst({
    where: { studentId, isActive: true },
  });
  if (!allocation)
    throw new AppError('You must be allocated to a hostel to raise a complaint', 400);

  return prisma.hostelComplaint.create({
    data: {
      ...data,
      studentId,
      hostelId: allocation.hostelId,
      roomId: allocation.roomId,
    },
  });
}

export async function listComplaints(userId: string, isWarden: boolean) {
  return prisma.hostelComplaint.findMany({
    where: isWarden ? undefined : { studentId: userId },
    include: {
      student: { select: { id: true, name: true, email: true } },
      room: { select: { roomNumber: true } },
      comments: {
        include: { author: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'asc' },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function updateComplaintStatus(id: string, status: ComplaintStatus) {
  return prisma.hostelComplaint.update({ where: { id }, data: { status } });
}

export async function addComplaintComment(
  complaintId: string,
  authorId: string,
  content: string,
  isStaff = false,
) {
  const complaint = await prisma.hostelComplaint.findUnique({
    where: { id: complaintId },
    select: { id: true, studentId: true },
  });
  if (!complaint) {
    throw new AppError('Complaint not found', 404);
  }
  if (!isStaff && complaint.studentId !== authorId) {
    throw new AppError('You can only comment on your own hostel complaints', 403);
  }

  return prisma.hostelComplaintComment.create({
    data: { complaintId, authorId, content },
    include: { author: { select: { id: true, name: true } } },
  });
}

export async function rateComplaint(
  id: string,
  studentId: string,
  rating: number,
  feedback?: string,
) {
  const complaint = await prisma.hostelComplaint.findUnique({ where: { id } });
  if (!complaint || complaint.studentId !== studentId)
    throw new AppError('Complaint not found', 404);
  if (complaint.status !== ComplaintStatus.RESOLVED) {
    throw new AppError('Only resolved complaints can be rated', 400);
  }
  return prisma.hostelComplaint.update({ where: { id }, data: { rating, feedback } });
}

export async function createOutpass(
  studentId: string,
  data: { fromDate: Date; toDate: Date; reason: string },
) {
  if (data.toDate <= data.fromDate) {
    throw new AppError('Return date must be after departure date', 400);
  }
  const allocation = await prisma.hostelAllocation.findFirst({
    where: { studentId, isActive: true },
  });
  if (!allocation)
    throw new AppError('You must be allocated to a hostel to apply for outpass', 400);

  return prisma.hostelOutpass.create({
    data: { ...data, studentId, hostelId: allocation.hostelId },
  });
}

export async function listOutpasses(userId: string, isWarden: boolean) {
  return prisma.hostelOutpass.findMany({
    where: isWarden ? undefined : { studentId: userId },
    include: { student: { select: { id: true, name: true, email: true, rollNumber: true } } },
    orderBy: { createdAt: 'desc' },
  });
}

export async function reviewOutpass(
  id: string,
  reviewerId: string,
  status: 'APPROVED' | 'REJECTED',
  reviewReason?: string,
) {
  const outpass = await prisma.hostelOutpass.findUnique({ where: { id } });
  if (!outpass || !canReviewOutpass(outpass.status)) {
    throw new AppError('Pending outpass not found', 400);
  }

  const updated = await prisma.hostelOutpass.update({
    where: { id },
    data: { status, reviewReason, reviewedById: reviewerId },
  });

  void notify([outpass.studentId], {
    type: 'SYSTEM',
    title: `Outpass ${status}`,
    body: `Your outpass request has been ${status.toLowerCase()}.`,
    link: '/hostel',
    metadata: { outpassId: id },
  }).catch(() => {});

  return updated;
}

export async function recordVisitor(
  recordedById: string,
  data: {
    hostelId: string;
    studentId: string;
    visitorName: string;
    phone?: string;
    purpose?: string;
  },
) {
  return prisma.hostelVisitor.create({
    data: { ...data, recordedById },
    include: { student: { select: { id: true, name: true } } },
  });
}

export async function checkoutVisitor(id: string) {
  return prisma.hostelVisitor.update({ where: { id }, data: { timeOut: new Date() } });
}

export async function listVisitors(hostelId?: string) {
  return prisma.hostelVisitor.findMany({
    where: hostelId ? { hostelId } : undefined,
    include: { student: { select: { id: true, name: true, rollNumber: true } } },
    orderBy: { timeIn: 'desc' },
    take: 50,
  });
}

export async function upsertMessMenu(
  updatedById: string,
  data: {
    hostelId: string;
    dayOfWeek: 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY' | 'SUNDAY';
    breakfast: string;
    lunch: string;
    snacks: string;
    dinner: string;
  },
) {
  return prisma.hostelMessMenu.upsert({
    where: { hostelId_dayOfWeek: { hostelId: data.hostelId, dayOfWeek: data.dayOfWeek } },
    create: { ...data, updatedById },
    update: { ...data, updatedById },
  });
}

export async function createAnnouncement(
  authorId: string,
  data: { hostelId: string; title: string; content: string },
) {
  return prisma.hostelAnnouncement.create({ data: { ...data, authorId } });
}

export async function getWardenDashboard() {
  const [totalBeds, occupiedBeds, openComplaints, pendingOutpasses, pendingRoomChanges] =
    await Promise.all([
      prisma.hostelBed.count(),
      prisma.hostelBed.count({ where: { isOccupied: true } }),
      prisma.hostelComplaint.count({ where: { status: { not: ComplaintStatus.RESOLVED } } }),
      prisma.hostelOutpass.count({ where: { status: OutpassStatus.PENDING } }),
      prisma.hostelRoomChangeRequest.count({ where: { status: RoomChangeStatus.PENDING } }),
    ]);

  return {
    totalBeds,
    occupiedBeds,
    vacantBeds: Math.max(0, totalBeds - occupiedBeds),
    occupancyRate: totalBeds > 0 ? Math.round((occupiedBeds / totalBeds) * 100) : 0,
    openComplaints,
    pendingOutpasses,
    pendingRoomChanges,
  };
}
