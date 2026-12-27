import {
  ComplaintStatus,
  Gender,
  HostelRoomStatus,
  HostelType,
  OutpassStatus,
  Role,
  RoomApplicationStatus,
  RoomChangeStatus,
} from '@prisma/client';
import { prisma } from '../../config/db.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import { notify } from '../notifications/notifications.service.js';
import { assertCanManageHostel, buildCsv, getManagedHostelIds } from './hostel.shared.js';

export function assertRoomHasCapacity(
  activeOccupants: number,
  capacity: number,
  status: HostelRoomStatus,
) {
  if (status === HostelRoomStatus.MAINTENANCE) {
    throw new AppError('Room is under maintenance', 400, 'ROOM_MAINTENANCE');
  }
  if (activeOccupants >= capacity) {
    throw new AppError('Room is already at full capacity', 400, 'ROOM_FULL');
  }
}

export function assertGenderMatchesHostel(
  hostelType: HostelType,
  studentGender: Gender | null | undefined,
) {
  if (hostelType === HostelType.COED) return;
  if (!studentGender || studentGender === Gender.OTHER) return;
  if (hostelType === HostelType.BOYS && studentGender !== Gender.MALE) {
    throw new AppError(
      'Only male students can be allotted to a boys hostel',
      400,
      'GENDER_MISMATCH',
    );
  }
  if (hostelType === HostelType.GIRLS && studentGender !== Gender.FEMALE) {
    throw new AppError(
      'Only female students can be allotted to a girls hostel',
      400,
      'GENDER_MISMATCH',
    );
  }
}

export function canReviewOutpass(currentStatus: OutpassStatus): boolean {
  return currentStatus === OutpassStatus.PENDING;
}

export async function listHostels() {
  return prisma.hostel.findMany({
    include: {
      warden: { select: { id: true, name: true, email: true, phone: true } },
      blocks: { orderBy: { name: 'asc' } },
      _count: {
        select: {
          blocks: true,
          floors: true,
          rooms: true,
          allocations: { where: { isActive: true } },
        },
      },
    },
    orderBy: { name: 'asc' },
  });
}

export async function createHostel(
  actor: AuthUser,
  data: {
    name: string;
    type: HostelType;
    wardenId?: string;
    address?: string;
    rules?: string;
  },
) {
  if (actor.role !== Role.ADMIN && actor.role !== Role.WARDEN) {
    throw new AppError('Only admins or wardens can create hostels', 403, 'FORBIDDEN');
  }
  const wardenId = data.wardenId ?? (actor.role === Role.WARDEN ? actor.id : undefined);
  return prisma.hostel.create({
    data: {
      name: data.name,
      type: data.type,
      wardenId,
      address: data.address,
      rules: data.rules,
    },
    include: { warden: { select: { id: true, name: true, email: true, phone: true } } },
  });
}

export async function updateHostel(
  actor: AuthUser,
  hostelId: string,
  data: {
    name?: string;
    type?: HostelType;
    wardenId?: string;
    address?: string;
    rules?: string;
  },
) {
  await assertCanManageHostel(actor, hostelId);
  return prisma.hostel.update({
    where: { id: hostelId },
    data,
    include: { warden: { select: { id: true, name: true, email: true, phone: true } } },
  });
}

export async function createBlock(
  actor: AuthUser,
  data: { hostelId: string; name: string; code?: string },
) {
  await assertCanManageHostel(actor, data.hostelId);
  return prisma.hostelBlock.create({ data });
}

export async function listBlocks(hostelId?: string) {
  return prisma.hostelBlock.findMany({
    where: hostelId ? { hostelId } : undefined,
    include: {
      _count: { select: { floors: true, rooms: true } },
    },
    orderBy: { name: 'asc' },
  });
}

export async function createFloor(
  actor: AuthUser,
  data: { hostelId: string; blockId?: string; floorNumber: number; name?: string },
) {
  await assertCanManageHostel(actor, data.hostelId);
  return prisma.hostelFloor.create({ data });
}

export async function listFloors(hostelId?: string) {
  return prisma.hostelFloor.findMany({
    where: hostelId ? { hostelId } : undefined,
    include: { block: { select: { id: true, name: true, code: true } } },
    orderBy: [{ hostelId: 'asc' }, { floorNumber: 'asc' }],
  });
}

export async function createRoom(
  actor: AuthUser,
  data: {
    hostelId: string;
    blockId?: string;
    floorId: string;
    roomNumber: string;
    capacity: number;
    type: string;
    amenities?: string[];
    fee?: number;
    status: HostelRoomStatus;
  },
) {
  await assertCanManageHostel(actor, data.hostelId);
  return prisma.$transaction(async (tx) => {
    const room = await tx.hostelRoom.create({
      data: {
        hostelId: data.hostelId,
        blockId: data.blockId,
        floorId: data.floorId,
        roomNumber: data.roomNumber,
        capacity: data.capacity,
        type: data.type,
        amenities: data.amenities ?? [],
        fee: data.fee,
        status: data.status,
      },
    });
    const beds = Array.from({ length: data.capacity }, (_, i) => ({
      roomId: room.id,
      bedNumber: `B${i + 1}`,
    }));
    await tx.hostelBed.createMany({ data: beds });
    return tx.hostelRoom.findUnique({
      where: { id: room.id },
      include: { beds: true, block: true, floor: true },
    });
  });
}

export async function updateRoom(
  actor: AuthUser,
  roomId: string,
  data: {
    blockId?: string | null;
    capacity?: number;
    type?: string;
    amenities?: string[];
    fee?: number | null;
    status?: HostelRoomStatus;
  },
) {
  const room = await prisma.hostelRoom.findUnique({ where: { id: roomId } });
  if (!room) throw new AppError('Room not found', 404, 'ROOM_NOT_FOUND');
  await assertCanManageHostel(actor, room.hostelId);
  return prisma.hostelRoom.update({
    where: { id: roomId },
    data,
    include: { beds: true, block: true, floor: true },
  });
}

export async function createBed(actor: AuthUser, data: { roomId: string; bedNumber: string }) {
  const room = await prisma.hostelRoom.findUnique({ where: { id: data.roomId } });
  if (!room) throw new AppError('Room not found', 404, 'ROOM_NOT_FOUND');
  await assertCanManageHostel(actor, room.hostelId);
  return prisma.hostelBed.create({ data });
}

export async function listRooms(filters?: {
  hostelId?: string;
  blockId?: string;
  status?: HostelRoomStatus;
}) {
  return prisma.hostelRoom.findMany({
    where: {
      ...(filters?.hostelId ? { hostelId: filters.hostelId } : {}),
      ...(filters?.blockId ? { blockId: filters.blockId } : {}),
      ...(filters?.status ? { status: filters.status } : {}),
    },
    include: {
      hostel: { select: { id: true, name: true, type: true } },
      block: { select: { id: true, name: true, code: true } },
      floor: true,
      beds: { orderBy: { bedNumber: 'asc' } },
      _count: { select: { allocations: { where: { isActive: true } } } },
    },
    orderBy: [{ hostelId: 'asc' }, { roomNumber: 'asc' }],
  });
}

export async function listStudentsForAllocation(actor: AuthUser, search?: string) {
  if (actor.role !== Role.ADMIN && actor.role !== Role.WARDEN) {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }
  const q = search?.trim();
  return prisma.user.findMany({
    where: {
      role: Role.STUDENT,
      isActive: true,
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { email: { contains: q, mode: 'insensitive' } },
              { rollNumber: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    select: {
      id: true,
      name: true,
      email: true,
      rollNumber: true,
      gender: true,
      year: true,
      department: { select: { code: true, name: true } },
    },
    orderBy: { name: 'asc' },
    take: 50,
  });
}

export async function allocateStudent(
  data: {
    hostelId: string;
    roomId: string;
    bedId?: string;
    studentId: string;
  },
  actor?: AuthUser,
) {
  if (actor) {
    await assertCanManageHostel(actor, data.hostelId);
  }

  const [room, student] = await Promise.all([
    prisma.hostelRoom.findUnique({
      where: { id: data.roomId },
      include: { hostel: true },
    }),
    prisma.user.findUnique({
      where: { id: data.studentId },
      select: { id: true, gender: true, name: true },
    }),
  ]);

  if (!room || room.hostelId !== data.hostelId) {
    throw new AppError('Room not found in specified hostel', 404, 'ROOM_NOT_FOUND');
  }
  if (!student) {
    throw new AppError('Student not found', 404, 'STUDENT_NOT_FOUND');
  }

  assertGenderMatchesHostel(room.hostel.type, student.gender);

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
      'DOUBLE_ALLOCATION',
    );
  }

  let bedId = data.bedId;
  if (bedId) {
    const bed = await prisma.hostelBed.findUnique({ where: { id: bedId } });
    if (!bed || bed.roomId !== data.roomId || bed.isOccupied) {
      throw new AppError('Selected bed is unavailable', 400, 'BED_UNAVAILABLE');
    }
  } else {
    const availableBed = await prisma.hostelBed.findFirst({
      where: { roomId: data.roomId, isOccupied: false },
      orderBy: { bedNumber: 'asc' },
    });
    if (availableBed) bedId = availableBed.id;
  }

  const allocation = await prisma.$transaction(async (tx) => {
    const created = await tx.hostelAllocation.create({
      data: {
        hostelId: data.hostelId,
        roomId: data.roomId,
        bedId,
        studentId: data.studentId,
      },
      include: {
        hostel: true,
        room: true,
        bed: true,
        student: { select: { id: true, name: true, email: true, gender: true } },
      },
    });

    if (bedId) {
      await tx.hostelBed.update({ where: { id: bedId }, data: { isOccupied: true } });
    }
    if (activeOccupants + 1 >= room.capacity) {
      await tx.hostelRoom.update({
        where: { id: room.id },
        data: { status: HostelRoomStatus.FULL },
      });
    }
    return created;
  });

  void notify([data.studentId], {
    type: 'HOSTEL',
    title: 'Hostel Room Allotted',
    body: `You have been allotted ${room.hostel.name}, Room ${room.roomNumber}.`,
    link: '/hostel',
    metadata: { allocationId: allocation.id },
  }).catch(() => {});

  return allocation;
}

export async function vacateStudent(
  allocationId: string,
  options?: {
    clearanceChecklist?: Record<string, boolean>;
    checkoutNote?: string;
  },
  actor?: AuthUser,
) {
  const allocation = await prisma.hostelAllocation.findUnique({ where: { id: allocationId } });
  if (!allocation || !allocation.isActive) {
    throw new AppError('Active allocation not found', 404, 'ALLOCATION_NOT_FOUND');
  }
  if (actor) {
    await assertCanManageHostel(actor, allocation.hostelId);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.hostelAllocation.update({
      where: { id: allocationId },
      data: {
        isActive: false,
        vacatedAt: new Date(),
        ...(options?.clearanceChecklist ? { clearanceChecklist: options.clearanceChecklist } : {}),
        ...(options?.checkoutNote ? { checkoutNote: options.checkoutNote } : {}),
      },
    });
    if (allocation.bedId) {
      await tx.hostelBed.update({ where: { id: allocation.bedId }, data: { isOccupied: false } });
    }
    await tx.hostelRoom.update({
      where: { id: allocation.roomId },
      data: { status: HostelRoomStatus.AVAILABLE },
    });
    return row;
  });

  void notify([allocation.studentId], {
    type: 'HOSTEL',
    title: 'Hostel Checkout Completed',
    body: 'Your hostel room allocation has been closed and cleared.',
    link: '/hostel',
  }).catch(() => {});

  return updated;
}

export async function listActiveAllocations(actor: AuthUser, hostelId?: string) {
  if (actor.role !== Role.ADMIN && actor.role !== Role.WARDEN) {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }
  const managedIds = await getManagedHostelIds(actor);
  const effectiveHostelIds = hostelId ? managedIds.filter((id) => id === hostelId) : managedIds;

  return prisma.hostelAllocation.findMany({
    where: {
      isActive: true,
      hostelId: { in: effectiveHostelIds },
    },
    include: {
      hostel: { select: { id: true, name: true, type: true } },
      room: {
        select: {
          id: true,
          roomNumber: true,
          type: true,
          fee: true,
          block: { select: { id: true, name: true } },
          floor: { select: { id: true, floorNumber: true, name: true } },
        },
      },
      bed: { select: { id: true, bedNumber: true } },
      student: {
        select: {
          id: true,
          name: true,
          email: true,
          rollNumber: true,
          phone: true,
          year: true,
          gender: true,
          department: { select: { code: true, name: true } },
        },
      },
    },
    orderBy: [{ hostelId: 'asc' }, { allocatedAt: 'desc' }],
  });
}

export async function exportResidentsCsv(actor: AuthUser, hostelId?: string) {
  if (hostelId) {
    await assertCanManageHostel(actor, hostelId);
  }
  const allocations = await listActiveAllocations(actor, hostelId);
  const headers = [
    'Hostel',
    'Block',
    'Room',
    'Bed',
    'Room Type',
    'Student Name',
    'Roll Number',
    'Department',
    'Year',
    'Email',
    'Phone',
    'Allotted At',
  ];
  const rows = allocations.map((a) => [
    a.hostel.name,
    a.room.block?.name ?? '',
    a.room.roomNumber,
    a.bed?.bedNumber ?? '',
    a.room.type,
    a.student.name,
    a.student.rollNumber ?? '',
    a.student.department?.code ?? '',
    a.student.year ?? '',
    a.student.email,
    a.student.phone ?? '',
    a.allocatedAt.toISOString(),
  ]);
  return {
    filename: `hostel-residents-${new Date().toISOString().slice(0, 10)}.csv`,
    csv: buildCsv(headers, rows),
  };
}

export async function getMyHostel(studentId: string) {
  const [allocation, applications, roomChangeRequests] = await Promise.all([
    prisma.hostelAllocation.findFirst({
      where: { studentId, isActive: true },
      include: {
        hostel: {
          include: {
            warden: { select: { id: true, name: true, email: true, phone: true } },
          },
        },
        room: { include: { block: true, floor: true } },
        bed: true,
      },
    }),
    prisma.hostelApplication.findMany({
      where: { studentId },
      include: {
        preferredHostel: { select: { id: true, name: true, type: true } },
        allocatedRoom: { select: { id: true, roomNumber: true, type: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.hostelRoomChangeRequest.findMany({
      where: { studentId },
      include: {
        currentRoom: { select: { id: true, roomNumber: true } },
        requestedRoom: { select: { id: true, roomNumber: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  if (!allocation) {
    return {
      allocation: null,
      roommates: [],
      announcements: [],
      messMenu: [],
      applications,
      roomChangeRequests,
      feesLink: '/fees',
    };
  }

  const [roommates, announcements, messMenu] = await Promise.all([
    prisma.hostelAllocation.findMany({
      where: { roomId: allocation.roomId, isActive: true, studentId: { not: studentId } },
      include: {
        student: {
          // Strict privacy: expose only name, department, and year to roommates
          select: {
            id: true,
            name: true,
            year: true,
            department: { select: { code: true, name: true } },
          },
        },
      },
    }),
    prisma.hostelAnnouncement.findMany({
      where: { hostelId: allocation.hostelId },
      orderBy: { createdAt: 'desc' },
      take: 15,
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
    applications,
    roomChangeRequests,
    feesLink: '/fees',
  };
}

export async function createApplication(
  studentId: string,
  data: {
    preferredHostelId?: string;
    preferredRoomType?: string;
    notes?: string;
  },
) {
  const existingAlloc = await prisma.hostelAllocation.findFirst({
    where: { studentId, isActive: true },
  });
  if (existingAlloc) {
    throw new AppError(
      'You already have an active hostel room allocation. Use room change request instead.',
      409,
      'ALREADY_ALLOCATED',
    );
  }

  const pending = await prisma.hostelApplication.findFirst({
    where: { studentId, status: RoomApplicationStatus.PENDING },
  });
  if (pending) {
    throw new AppError('You already have a pending hostel application.', 409, 'PENDING_EXISTS');
  }

  if (data.preferredHostelId) {
    const [hostel, student] = await Promise.all([
      prisma.hostel.findUnique({ where: { id: data.preferredHostelId } }),
      prisma.user.findUnique({ where: { id: studentId }, select: { gender: true } }),
    ]);
    if (!hostel) throw new AppError('Preferred hostel not found', 404, 'HOSTEL_NOT_FOUND');
    assertGenderMatchesHostel(hostel.type, student?.gender);
  }

  return prisma.hostelApplication.create({
    data: {
      studentId,
      preferredHostelId: data.preferredHostelId,
      preferredRoomType: data.preferredRoomType,
      notes: data.notes,
    },
    include: {
      preferredHostel: { select: { id: true, name: true, type: true } },
    },
  });
}

export async function listApplications(
  actor: AuthUser,
  filters?: { hostelId?: string; status?: RoomApplicationStatus },
) {
  const isStaff = actor.role === Role.WARDEN || actor.role === Role.ADMIN;
  if (!isStaff) {
    return prisma.hostelApplication.findMany({
      where: { studentId: actor.id },
      include: {
        preferredHostel: { select: { id: true, name: true, type: true } },
        allocatedRoom: { select: { id: true, roomNumber: true, type: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  const managedIds = await getManagedHostelIds(actor);
  const hostelFilter = filters?.hostelId
    ? { preferredHostelId: managedIds.includes(filters.hostelId) ? filters.hostelId : '__none__' }
    : actor.role === Role.WARDEN
      ? {
          OR: [{ preferredHostelId: { in: managedIds } }, { preferredHostelId: null }],
        }
      : {};

  return prisma.hostelApplication.findMany({
    where: {
      ...(filters?.status ? { status: filters.status } : {}),
      ...hostelFilter,
    },
    include: {
      student: {
        select: {
          id: true,
          name: true,
          email: true,
          rollNumber: true,
          gender: true,
          year: true,
          department: { select: { code: true, name: true } },
        },
      },
      preferredHostel: { select: { id: true, name: true, type: true } },
      allocatedRoom: { select: { id: true, roomNumber: true, type: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function reviewApplication(
  actor: AuthUser,
  applicationId: string,
  data: {
    status: 'APPROVED' | 'REJECTED';
    roomId?: string;
    bedId?: string;
    reviewReason?: string;
  },
) {
  const app = await prisma.hostelApplication.findUnique({ where: { id: applicationId } });
  if (!app || app.status !== RoomApplicationStatus.PENDING) {
    throw new AppError('Pending application not found', 404, 'APPLICATION_NOT_FOUND');
  }

  if (data.status === 'REJECTED') {
    if (app.preferredHostelId) {
      await assertCanManageHostel(actor, app.preferredHostelId);
    }
    const updated = await prisma.hostelApplication.update({
      where: { id: applicationId },
      data: {
        status: RoomApplicationStatus.REJECTED,
        reviewReason: data.reviewReason,
        reviewedById: actor.id,
        reviewedAt: new Date(),
      },
    });
    void notify([app.studentId], {
      type: 'HOSTEL',
      title: 'Hostel Application Rejected',
      body: data.reviewReason || 'Your hostel application could not be approved at this time.',
      link: '/hostel',
    }).catch(() => {});
    return updated;
  }

  if (!data.roomId) {
    throw new AppError('A room must be selected to approve an application', 400, 'ROOM_REQUIRED');
  }
  const room = await prisma.hostelRoom.findUnique({ where: { id: data.roomId } });
  if (!room) throw new AppError('Room not found', 404, 'ROOM_NOT_FOUND');
  await assertCanManageHostel(actor, room.hostelId);

  const allocation = await allocateStudent(
    {
      hostelId: room.hostelId,
      roomId: room.id,
      bedId: data.bedId,
      studentId: app.studentId,
    },
    actor,
  );

  const updated = await prisma.hostelApplication.update({
    where: { id: applicationId },
    data: {
      status: RoomApplicationStatus.APPROVED,
      allocatedRoomId: room.id,
      reviewReason: data.reviewReason,
      reviewedById: actor.id,
      reviewedAt: new Date(),
    },
  });

  return { application: updated, allocation };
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

export async function listRoomChangeRequests(actor: AuthUser) {
  const isStaff = actor.role === Role.WARDEN || actor.role === Role.ADMIN;
  if (!isStaff) {
    return prisma.hostelRoomChangeRequest.findMany({
      where: { studentId: actor.id },
      include: {
        currentRoom: { select: { id: true, roomNumber: true } },
        requestedRoom: { select: { id: true, roomNumber: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }
  const managedIds = await getManagedHostelIds(actor);
  return prisma.hostelRoomChangeRequest.findMany({
    where: { currentRoom: { hostelId: { in: managedIds } } },
    include: {
      student: { select: { id: true, name: true, rollNumber: true, year: true } },
      currentRoom: { select: { id: true, roomNumber: true, hostelId: true } },
      requestedRoom: { select: { id: true, roomNumber: true, hostelId: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function reviewRoomChange(
  id: string,
  reviewerId: string,
  status: 'APPROVED' | 'REJECTED',
  reviewReason?: string,
  actor?: AuthUser,
) {
  const req = await prisma.hostelRoomChangeRequest.findUnique({
    where: { id },
    include: { currentRoom: true, requestedRoom: { include: { hostel: true } } },
  });
  if (!req || req.status !== RoomChangeStatus.PENDING) {
    throw new AppError('Pending room change request not found', 400);
  }
  if (actor) {
    await assertCanManageHostel(actor, req.currentRoom.hostelId);
  }

  if (status === 'APPROVED' && req.requestedRoomId && req.requestedRoom) {
    const activeAlloc = await prisma.hostelAllocation.findFirst({
      where: { studentId: req.studentId, isActive: true },
    });
    if (activeAlloc) {
      await vacateStudent(activeAlloc.id, { checkoutNote: `Transferred via request ${id}` }, actor);
      await allocateStudent(
        {
          hostelId: req.requestedRoom.hostelId,
          roomId: req.requestedRoom.id,
          studentId: req.studentId,
        },
        actor,
      );
    }
  }

  const updated = await prisma.hostelRoomChangeRequest.update({
    where: { id },
    data: { status, reviewReason, reviewedById: reviewerId },
  });

  void notify([req.studentId], {
    type: 'HOSTEL',
    title: `Room Change ${status}`,
    body: reviewReason || `Your room change request has been ${status.toLowerCase()}.`,
    link: '/hostel',
  }).catch(() => {});

  return updated;
}

export async function createComplaint(
  studentId: string,
  data: {
    category:
      | 'ELECTRICITY'
      | 'WATER'
      | 'CLEANING'
      | 'WIFI'
      | 'PLUMBING'
      | 'FURNITURE'
      | 'INTERNET'
      | 'MESS'
      | 'OTHER';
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
  return prisma.hostelComplaint.update({
    where: { id },
    data: {
      status,
      ...(status === ComplaintStatus.RESOLVED ? { resolvedAt: new Date() } : {}),
      ...(status === ComplaintStatus.CLOSED ? { closedAt: new Date() } : {}),
    },
  });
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
  if (
    complaint.status !== ComplaintStatus.RESOLVED &&
    complaint.status !== ComplaintStatus.CLOSED
  ) {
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
    link: '/outpass',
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
  actor?: AuthUser,
) {
  if (actor) {
    await assertCanManageHostel(actor, data.hostelId);
  }
  return prisma.hostelAnnouncement.create({ data: { ...data, authorId } });
}

export async function getWardenDashboard(actor?: AuthUser) {
  const hostelFilter = actor && actor.role === Role.WARDEN ? { wardenId: actor.id } : undefined;
  const hostels = await prisma.hostel.findMany({
    where: hostelFilter,
    include: {
      blocks: {
        include: {
          rooms: {
            include: { beds: { select: { id: true, isOccupied: true } } },
          },
        },
      },
      rooms: {
        include: { beds: { select: { id: true, isOccupied: true } } },
      },
    },
    orderBy: { name: 'asc' },
  });

  const hostelIds = hostels.map((h) => h.id);
  const scopeWhere = actor?.role === Role.WARDEN ? { hostelId: { in: hostelIds } } : {};

  const [
    totalBeds,
    occupiedBeds,
    openComplaints,
    pendingOutpasses,
    pendingRoomChanges,
    pendingApplications,
  ] = await Promise.all([
    actor?.role === Role.WARDEN
      ? prisma.hostelBed.count({ where: { room: { hostelId: { in: hostelIds } } } })
      : prisma.hostelBed.count(),
    actor?.role === Role.WARDEN
      ? prisma.hostelBed.count({
          where: { isOccupied: true, room: { hostelId: { in: hostelIds } } },
        })
      : prisma.hostelBed.count({ where: { isOccupied: true } }),
    prisma.hostelComplaint.count({
      where: {
        ...scopeWhere,
        status: { notIn: [ComplaintStatus.RESOLVED, ComplaintStatus.CLOSED] },
      },
    }),
    prisma.hostelOutpass.count({ where: { ...scopeWhere, status: OutpassStatus.PENDING } }),
    prisma.hostelRoomChangeRequest.count({
      where: {
        ...(actor?.role === Role.WARDEN ? { currentRoom: { hostelId: { in: hostelIds } } } : {}),
        status: RoomChangeStatus.PENDING,
      },
    }),
    prisma.hostelApplication.count({
      where: {
        status: RoomApplicationStatus.PENDING,
        ...(actor?.role === Role.WARDEN
          ? { OR: [{ preferredHostelId: { in: hostelIds } }, { preferredHostelId: null }] }
          : {}),
      },
    }),
  ]);

  const occupancyByHostel = hostels.map((h) => {
    const hTotal = h.rooms.reduce((sum, r) => sum + r.beds.length, 0);
    const hOccupied = h.rooms.reduce(
      (sum, r) => sum + r.beds.filter((b) => b.isOccupied).length,
      0,
    );
    const blocks = h.blocks.map((blk) => {
      const bTotal = blk.rooms.reduce((sum, r) => sum + r.beds.length, 0);
      const bOccupied = blk.rooms.reduce(
        (sum, r) => sum + r.beds.filter((b) => b.isOccupied).length,
        0,
      );
      return {
        blockId: blk.id,
        blockName: blk.name,
        totalBeds: bTotal,
        occupiedBeds: bOccupied,
        vacantBeds: Math.max(0, bTotal - bOccupied),
        occupancyRate: bTotal > 0 ? Math.round((bOccupied / bTotal) * 100) : 0,
      };
    });
    return {
      hostelId: h.id,
      hostelName: h.name,
      type: h.type,
      totalBeds: hTotal,
      occupiedBeds: hOccupied,
      vacantBeds: Math.max(0, hTotal - hOccupied),
      occupancyRate: hTotal > 0 ? Math.round((hOccupied / hTotal) * 100) : 0,
      blocks,
    };
  });

  return {
    totalBeds,
    occupiedBeds,
    vacantBeds: Math.max(0, totalBeds - occupiedBeds),
    occupancyRate: totalBeds > 0 ? Math.round((occupiedBeds / totalBeds) * 100) : 0,
    openComplaints,
    pendingOutpasses,
    pendingRoomChanges,
    pendingApplications,
    occupancyByHostel,
  };
}
