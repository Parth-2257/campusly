import { GateDirection, GateLogEntityType, Role, VehicleRegistrationStatus } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockPrisma = {
  vehicleRegistration: { findUnique: vi.fn() },
  gateLog: { create: vi.fn(), groupBy: vi.fn() },
  parkingLot: { findMany: vi.fn() },
  campusAlert: { create: vi.fn() },
  adminAuditLog: { create: vi.fn() },
  user: { findMany: vi.fn() },
  $transaction: vi.fn(async (cb: (tx: typeof mockPrisma) => Promise<unknown>) => cb(mockPrisma)),
};

vi.mock('../../config/db.js', () => ({ prisma: mockPrisma }));
vi.mock('../../config/socket.js', () => ({
  emitEventBroadcast: vi.fn(),
}));
vi.mock('../notifications/notifications.service.js', () => ({
  notify: vi.fn().mockResolvedValue({ createdCount: 0, pushedCount: 0 }),
}));

const {
  listParkingLots,
  logVehicleGateEvent,
  lookupVehicleByPlate,
  normalizePlate,
  triggerCampusAlert,
} = await import('./gate.service.js');

describe('Gate & Vehicle Service', () => {
  const admin = { id: 'adm-1', email: 'admin@campusly.local', role: Role.ADMIN };
  const security = { id: 'sec-1', email: 'sec@campusly.local', role: Role.SECURITY };
  const student = { id: 'stu-1', email: 'stu@campusly.local', role: Role.STUDENT };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('normalizes number plates and looks up registered vs unregistered vehicles', async () => {
    expect(normalizePlate('dl-01 ab 1234')).toBe('DL01AB1234');

    mockPrisma.vehicleRegistration.findUnique.mockResolvedValueOnce({
      id: 'veh-1',
      numberPlate: 'DL01AB1234',
      status: VehicleRegistrationStatus.APPROVED,
      owner: { id: 'tea-1', name: 'Dr. Anita', role: Role.TEACHER },
    });
    const found = await lookupVehicleByPlate('dl 01-ab 1234');
    expect(found.registered).toBe(true);
    expect(found.numberPlate).toBe('DL01AB1234');

    mockPrisma.vehicleRegistration.findUnique.mockResolvedValueOnce(null);
    const missing = await lookupVehicleByPlate('MH12ZZ9999');
    expect(missing.registered).toBe(false);
    expect(missing.vehicle).toBeNull();
  });

  it('logs unregistered vehicles as visitor vehicles at the gate', async () => {
    mockPrisma.vehicleRegistration.findUnique.mockResolvedValueOnce(null);
    mockPrisma.gateLog.create.mockImplementationOnce(async ({ data }) => ({
      id: 'log-1',
      ...data,
    }));

    const log = await logVehicleGateEvent(security, {
      numberPlate: 'UP16AB0001',
      direction: GateDirection.ENTRY,
      gateName: 'Main Gate',
    });

    expect(log.entityType).toBe(GateLogEntityType.VEHICLE);
    expect(log.isUnregisteredVehicle).toBe(true);
    expect(log.subjectName).toContain('Visitor Vehicle');
  });

  it('computes live parking lot occupancy from entry and exit gate logs', async () => {
    mockPrisma.parkingLot.findMany.mockResolvedValue([
      { id: 'lot-1', code: 'LOT-A', name: 'Main Lot', capacity: 50, isActive: true },
    ]);
    mockPrisma.gateLog.groupBy.mockResolvedValue([
      { parkingLotId: 'lot-1', direction: GateDirection.ENTRY, _count: { _all: 18 } },
      { parkingLotId: 'lot-1', direction: GateDirection.EXIT, _count: { _all: 6 } },
    ]);

    const lots = await listParkingLots();
    expect(lots[0].occupied).toBe(12);
    expect(lots[0].available).toBe(38);
  });

  it('requires ADMIN role to trigger campus emergency alerts and writes an audit log', async () => {
    await expect(
      triggerCampusAlert(student, {
        severity: 'LOCKDOWN',
        title: 'Test',
        message: 'Test message',
        reason: 'Testing',
        confirm: true,
      }),
    ).rejects.toThrow(/Only admins/i);

    mockPrisma.campusAlert.create.mockResolvedValue({
      id: 'alert-1',
      severity: 'LOCKDOWN',
      title: 'Gate Lockdown',
    });
    mockPrisma.adminAuditLog.create.mockResolvedValue({ id: 'aud-1' });
    mockPrisma.user.findMany.mockResolvedValue([{ id: 'stu-1' }]);

    const alert = await triggerCampusAlert(admin, {
      severity: 'LOCKDOWN',
      title: 'Gate Lockdown',
      message: 'All gates locked temporarily.',
      reason: 'Security drill',
      confirm: true,
    });

    expect(alert.id).toBe('alert-1');
    expect(mockPrisma.adminAuditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'CAMPUS_ALERT_TRIGGERED',
          entityType: 'CampusAlert',
        }),
      }),
    );
  });
});
