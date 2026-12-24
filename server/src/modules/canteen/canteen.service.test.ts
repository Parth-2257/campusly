import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CanteenOrderStatus, CanteenPaymentStatus, Role } from '@prisma/client';
import type { Request, Response } from 'express';

const mockTx = {
  canteenMenuItem: {
    findMany: vi.fn(),
  },
  canteenOrderItem: {
    groupBy: vi.fn(),
  },
  canteenOrder: {
    create: vi.fn(),
  },
};

const mockPrisma = {
  canteenOrder: {
    findUnique: vi.fn(),
    update: vi.fn(),
  },
  $transaction: vi.fn(async (cb: (tx: typeof mockTx) => Promise<unknown>) => cb(mockTx)),
};

const emitUserNotification = vi.fn();
const emitCanteenStaffUpdate = vi.fn();

vi.mock('../../config/db.js', () => ({ prisma: mockPrisma }));
vi.mock('../../config/socket.js', () => ({
  emitUserNotification,
  emitCanteenStaffUpdate,
}));

const { assertValidOrderTransition, placeOrder, updateOrderStatus } = await import(
  './canteen.service.js'
);
const { requireRole } = await import('../../middleware/auth.middleware.js');
const { AppError } = await import('../../utils/AppError.js');

const student = { id: 'stu-1', email: 's1@campusly.local', role: Role.STUDENT };
const canteenStaff = { id: 'cnt-1', email: 'canteen@campusly.local', role: Role.CANTEEN_STAFF };

describe('canteen order status transitions and role permissions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('enforces valid order status transitions and blocks backwards or terminal transitions', () => {
    expect(() =>
      assertValidOrderTransition(CanteenOrderStatus.PLACED, CanteenOrderStatus.PREPARING),
    ).not.toThrow();
    expect(() =>
      assertValidOrderTransition(CanteenOrderStatus.PREPARING, CanteenOrderStatus.READY),
    ).not.toThrow();
    expect(() =>
      assertValidOrderTransition(CanteenOrderStatus.READY, CanteenOrderStatus.COLLECTED),
    ).not.toThrow();
    expect(() =>
      assertValidOrderTransition(CanteenOrderStatus.PLACED, CanteenOrderStatus.CANCELLED),
    ).not.toThrow();

    expect(() =>
      assertValidOrderTransition(CanteenOrderStatus.PLACED, CanteenOrderStatus.COLLECTED),
    ).toThrow();
    expect(() =>
      assertValidOrderTransition(CanteenOrderStatus.COLLECTED, CanteenOrderStatus.READY),
    ).toThrow();
    expect(() =>
      assertValidOrderTransition(CanteenOrderStatus.CANCELLED, CanteenOrderStatus.PREPARING),
    ).toThrow();
  });

  it('restricts canteen management routes to ADMIN and CANTEEN_STAFF only', () => {
    const guard = requireRole('ADMIN', 'CANTEEN_STAFF');

    for (const role of [Role.STUDENT, Role.TEACHER]) {
      let err: unknown;
      guard(
        { user: { id: 'u1', email: 'u@campusly.local', role } } as Request,
        {} as Response,
        (nextErr?: unknown) => {
          err = nextErr;
        },
      );
      expect(err).toBeInstanceOf(AppError);
      expect((err as InstanceType<typeof AppError>).statusCode).toBe(403);
    }

    for (const role of [Role.ADMIN, Role.CANTEEN_STAFF]) {
      let err: unknown = 'pending';
      guard(
        { user: { id: 'u2', email: 'staff@campusly.local', role } } as Request,
        {} as Response,
        (nextErr?: unknown) => {
          err = nextErr;
        },
      );
      expect(err).toBeUndefined();
    }
  });

  it('rejects orders exceeding remaining daily stock limit', async () => {
    mockTx.canteenMenuItem.findMany.mockResolvedValue([
      {
        id: 'item-1',
        name: 'Masala Dosa',
        price: 60,
        isAvailable: true,
        dailyStockLimit: 20,
      },
    ]);
    mockTx.canteenOrderItem.groupBy.mockResolvedValue([
      { menuItemId: 'item-1', _sum: { quantity: 18 } },
    ]);

    await expect(
      placeOrder(student, {
        pickupSlot: '12:30 - 12:45',
        paymentMethod: 'PAY_AT_COUNTER',
        items: [{ menuItemId: 'item-1', quantity: 3 }],
      }),
    ).rejects.toMatchObject({ statusCode: 409, code: 'INSUFFICIENT_STOCK' });
  });

  it('marks payment as PAID when order transitions to COLLECTED and emits Socket.IO notifications', async () => {
    mockPrisma.canteenOrder.findUnique.mockResolvedValue({
      id: 'ord-1',
      studentId: student.id,
      status: CanteenOrderStatus.READY,
      paymentStatus: CanteenPaymentStatus.PAY_AT_COUNTER,
    });
    mockPrisma.canteenOrder.update.mockResolvedValue({
      id: 'ord-1',
      orderNumber: 'ORD-123456',
      studentId: student.id,
      status: CanteenOrderStatus.COLLECTED,
      paymentStatus: CanteenPaymentStatus.PAID,
      student: { id: student.id, name: 'Aarav', email: 's1@campusly.local', rollNumber: null },
      items: [],
    });

    const updated = await updateOrderStatus(canteenStaff, 'ord-1', {
      status: CanteenOrderStatus.COLLECTED,
    });

    expect(updated.paymentStatus).toBe(CanteenPaymentStatus.PAID);
    expect(emitUserNotification).toHaveBeenCalledWith(
      student.id,
      'canteen:order:updated',
      updated,
    );
    expect(emitCanteenStaffUpdate).toHaveBeenCalledWith('canteen:order:updated', updated);
  });
});
