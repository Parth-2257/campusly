import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CarpoolRequestStatus, CarpoolRideStatus, Role } from '@prisma/client';

const mockTx = {
  carpoolRide: {
    findUnique: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
  },
  carpoolRequest: {
    findFirst: vi.fn(),
    update: vi.fn(),
  },
};

const mockPrisma = {
  carpoolRide: {
    findUnique: vi.fn(),
    update: vi.fn(),
  },
  carpoolRequest: {
    findUnique: vi.fn(),
    upsert: vi.fn(),
  },
  carpoolRating: {
    findUnique: vi.fn(),
    create: vi.fn(),
  },
  carpoolBlock: {
    findMany: vi.fn(),
  },
  $transaction: vi.fn(async (cb: (tx: typeof mockTx) => Promise<unknown>) => cb(mockTx)),
};

vi.mock('../../config/db.js', () => ({ prisma: mockPrisma }));
vi.mock('../notifications/notifications.service.js', () => ({
  notify: vi.fn(async () => ({ createdCount: 1, pushedCount: 0 })),
}));
vi.mock('../chat/chat.service.js', () => ({
  createOrGetDirectConversation: vi.fn(async () => ({ id: 'conv-ride-1' })),
}));

const { canCancelBeforeCutoff, rateParticipant, updateRequestStatus } =
  await import('./carpool.service.js');

const driver = { id: 'drv-1', email: 'd1@campusly.local', role: Role.STUDENT };
const rider = { id: 'rdr-1', email: 'r1@campusly.local', role: Role.STUDENT };
const bystander = { id: 'other-1', email: 'o1@campusly.local', role: Role.STUDENT };

describe('carpool service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('prevents overbooking atomically when accepting a seat request', async () => {
    mockTx.carpoolRide.findUnique.mockResolvedValue({
      id: 'ride-1',
      driverId: driver.id,
      fromLocation: 'Campus',
      toLocation: 'Station',
      departureTime: new Date(Date.now() + 5 * 60 * 60 * 1000),
      totalSeats: 2,
      availableSeats: 1,
      status: CarpoolRideStatus.OPEN,
    });
    mockTx.carpoolRequest.findFirst.mockResolvedValue({
      id: 'req-1',
      rideId: 'ride-1',
      riderId: rider.id,
      seatsRequested: 2,
      status: CarpoolRequestStatus.PENDING,
      rider: { id: rider.id, name: 'Meera' },
    });
    mockTx.carpoolRide.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      updateRequestStatus(driver, 'ride-1', 'req-1', { status: CarpoolRequestStatus.ACCEPTED }),
    ).rejects.toMatchObject({ statusCode: 409, code: 'OVERBOOKING_PREVENTED' });
  });

  it('restricts accept/reject to driver and prevents invalid status transitions', async () => {
    mockTx.carpoolRide.findUnique.mockResolvedValue({
      id: 'ride-1',
      driverId: driver.id,
      departureTime: new Date(Date.now() + 5 * 60 * 60 * 1000),
      totalSeats: 3,
      availableSeats: 3,
      status: CarpoolRideStatus.OPEN,
    });
    mockTx.carpoolRequest.findFirst.mockResolvedValue({
      id: 'req-1',
      rideId: 'ride-1',
      riderId: rider.id,
      seatsRequested: 1,
      status: CarpoolRequestStatus.PENDING,
      rider: { id: rider.id, name: 'Meera' },
    });

    await expect(
      updateRequestStatus(bystander, 'ride-1', 'req-1', { status: CarpoolRequestStatus.ACCEPTED }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });

    mockTx.carpoolRequest.findFirst.mockResolvedValue({
      id: 'req-1',
      rideId: 'ride-1',
      riderId: rider.id,
      seatsRequested: 1,
      status: CarpoolRequestStatus.REJECTED,
      rider: { id: rider.id, name: 'Meera' },
    });

    await expect(
      updateRequestStatus(driver, 'ride-1', 'req-1', { status: CarpoolRequestStatus.ACCEPTED }),
    ).rejects.toMatchObject({ statusCode: 409, code: 'INVALID_STATUS_TRANSITION' });
  });

  it('frees seats and reopens FULL ride on rider cancellation before cutoff', async () => {
    const futureDeparture = new Date(Date.now() + 4 * 60 * 60 * 1000);
    expect(canCancelBeforeCutoff(futureDeparture)).toBe(true);
    expect(canCancelBeforeCutoff(new Date(Date.now() + 10 * 60 * 1000))).toBe(false);

    mockTx.carpoolRide.findUnique.mockResolvedValue({
      id: 'ride-1',
      driverId: driver.id,
      fromLocation: 'Campus',
      toLocation: 'City Centre',
      departureTime: futureDeparture,
      totalSeats: 2,
      availableSeats: 0,
      status: CarpoolRideStatus.FULL,
    });
    mockTx.carpoolRequest.findFirst.mockResolvedValue({
      id: 'req-1',
      rideId: 'ride-1',
      riderId: rider.id,
      seatsRequested: 1,
      status: CarpoolRequestStatus.ACCEPTED,
      rider: { id: rider.id, name: 'Meera' },
    });
    mockTx.carpoolRequest.update.mockResolvedValue({
      id: 'req-1',
      rideId: 'ride-1',
      riderId: rider.id,
      status: CarpoolRequestStatus.CANCELLED,
      conversationId: 'conv-1',
      rider: { id: rider.id, name: 'Meera' },
    });

    const updated = await updateRequestStatus(rider, 'ride-1', 'req-1', {
      status: CarpoolRequestStatus.CANCELLED,
    });

    expect(updated.status).toBe(CarpoolRequestStatus.CANCELLED);
    expect(mockTx.carpoolRide.update).toHaveBeenCalledWith({
      where: { id: 'ride-1' },
      data: { availableSeats: 1, status: CarpoolRideStatus.OPEN },
    });
  });

  it('enforces one rating per rater-ratee pair on completed rides', async () => {
    mockPrisma.carpoolRide.findUnique.mockResolvedValue({
      id: 'ride-1',
      driverId: driver.id,
      status: CarpoolRideStatus.COMPLETED,
      requests: [{ riderId: rider.id }],
    });

    mockPrisma.carpoolRating.findUnique.mockResolvedValue({ id: 'cr-1' });
    await expect(
      rateParticipant(rider, 'ride-1', { rateeId: driver.id, rating: 5 }),
    ).rejects.toMatchObject({ statusCode: 409, code: 'ALREADY_RATED' });

    mockPrisma.carpoolRating.findUnique.mockResolvedValue(null);
    mockPrisma.carpoolRating.create.mockResolvedValue({ id: 'cr-2', rating: 5 });

    const created = await rateParticipant(rider, 'ride-1', {
      rateeId: driver.id,
      rating: 5,
      review: 'Punctual and friendly!',
    });
    expect(created.rating).toBe(5);
  });
});
