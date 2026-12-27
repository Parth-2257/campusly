import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FeeCategory,
  FeePaymentMethod,
  FeePaymentStatus,
  Role,
  StudentFeeStatus,
} from '@prisma/client';
import { MockPaymentProvider } from './payment.provider.js';

const mockTx = {
  feePayment: { findUnique: vi.fn(), update: vi.fn(), create: vi.fn() },
  studentFee: { findUnique: vi.fn(), update: vi.fn() },
  adminAuditLog: { create: vi.fn() },
};

const mockPrisma = {
  feeStructure: { create: vi.fn(), findMany: vi.fn(), findUnique: vi.fn() },
  studentFee: { findUnique: vi.fn(), findMany: vi.fn(), createMany: vi.fn() },
  feePayment: { findUnique: vi.fn(), create: vi.fn(), findMany: vi.fn() },
  $transaction: vi.fn(async (cb: (tx: typeof mockTx) => Promise<unknown>) => cb(mockTx)),
};

vi.mock('../../config/db.js', () => ({ prisma: mockPrisma }));
vi.mock('../notifications/notifications.service.js', () => ({
  notify: vi.fn().mockResolvedValue({ createdCount: 0, pushedCount: 0 }),
}));

const {
  calculateLateFinePaise,
  createFeeStructure,
  generateReceiptNumber,
  manualMarkAsPaid,
  verifyFeePayment,
} = await import('./fees.service.js');

const student = { id: 'stu-1', email: 's1@campusly.local', role: Role.STUDENT };

describe('fees payment signature verification, idempotency, receipts & permissions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('calculates late fine in integer paise with cap', () => {
    const due = new Date('2026-12-01T00:00:00Z');
    expect(calculateLateFinePaise(due, new Date('2026-12-01T00:00:00Z'), 5000, 100000)).toBe(0);
    expect(calculateLateFinePaise(due, new Date('2026-12-06T00:00:00Z'), 5000, 100000)).toBe(25000);
    expect(calculateLateFinePaise(due, new Date('2027-01-30T00:00:00Z'), 5000, 100000)).toBe(
      100000,
    );
  });

  it('generates unique formatted receipt numbers', () => {
    const r1 = generateReceiptNumber(new Date('2026-12-27T00:00:00Z'));
    const r2 = generateReceiptNumber(new Date('2026-12-27T00:00:00Z'));
    expect(r1).toMatch(/^CMP-RCP-20261227-[0-9A-F]{6}$/);
    expect(r1).not.toBe(r2);
  });

  it('rejects tampered payment signatures on the server', async () => {
    const provider = new MockPaymentProvider('unit_test_secret');
    mockPrisma.feePayment.findUnique.mockResolvedValue({
      id: 'pay-1',
      studentId: student.id,
      studentFeeId: 'sf-1',
      amountPaise: 100000,
      lateFinePaise: 0,
      status: FeePaymentStatus.INITIATED,
      gatewayOrderId: 'order_mock_1',
      studentFee: { feeStructure: { name: 'Tuition' } },
    });

    await expect(
      verifyFeePayment(
        student,
        { orderId: 'order_mock_1', paymentId: 'pay_mock_1', signature: 'forged_sig' },
        provider,
      ),
    ).rejects.toMatchObject({ statusCode: 400, code: 'INVALID_PAYMENT_SIGNATURE' });
  });

  it('verifies valid signature once and makes repeated confirmations idempotent', async () => {
    const provider = new MockPaymentProvider('unit_test_secret');
    const order = await provider.createOrder({
      amountPaise: 250000,
      currency: 'INR',
      receiptRef: 'fee_1',
    });

    // First confirmation (INITIATED -> COMPLETED)
    mockPrisma.feePayment.findUnique.mockResolvedValueOnce({
      id: 'pay-1',
      studentId: student.id,
      studentFeeId: 'sf-1',
      amountPaise: 250000,
      lateFinePaise: 0,
      status: FeePaymentStatus.INITIATED,
      gatewayOrderId: order.orderId,
      studentFee: { feeStructure: { name: 'Tuition' } },
    });
    mockTx.feePayment.findUnique.mockResolvedValueOnce({
      id: 'pay-1',
      status: FeePaymentStatus.INITIATED,
    });
    mockTx.feePayment.update.mockResolvedValueOnce({
      id: 'pay-1',
      status: FeePaymentStatus.COMPLETED,
      amountPaise: 250000,
      receiptNumber: 'CMP-RCP-20261227-ABCDEF',
    });
    mockTx.studentFee.findUnique.mockResolvedValueOnce({
      id: 'sf-1',
      amountPaise: 250000,
      paidPaise: 0,
      status: StudentFeeStatus.PENDING,
    });
    mockTx.studentFee.update.mockResolvedValueOnce({});

    const first = await verifyFeePayment(
      student,
      {
        orderId: order.orderId,
        paymentId: order.mockTestPayload!.paymentId,
        signature: order.mockTestPayload!.signature,
      },
      provider,
    );
    expect(first.idempotentReplay).toBe(false);
    expect(first.payment.status).toBe(FeePaymentStatus.COMPLETED);
    expect(mockTx.studentFee.update).toHaveBeenCalledTimes(1);

    // Second confirmation (already COMPLETED -> idempotent replay, no DB write)
    mockPrisma.feePayment.findUnique.mockResolvedValueOnce({
      id: 'pay-1',
      studentId: student.id,
      studentFeeId: 'sf-1',
      amountPaise: 250000,
      lateFinePaise: 0,
      status: FeePaymentStatus.COMPLETED,
      receiptNumber: 'CMP-RCP-20261227-ABCDEF',
      gatewayOrderId: order.orderId,
      studentFee: { feeStructure: { name: 'Tuition' } },
    });

    const second = await verifyFeePayment(
      student,
      {
        orderId: order.orderId,
        paymentId: order.mockTestPayload!.paymentId,
        signature: order.mockTestPayload!.signature,
      },
      provider,
    );
    expect(second.idempotentReplay).toBe(true);
    expect(mockTx.studentFee.update).toHaveBeenCalledTimes(1);
  });

  it('blocks non-admin users from admin fee endpoints', async () => {
    await expect(
      createFeeStructure(student, {
        name: 'Fake Fee',
        category: FeeCategory.TUITION,
        amountPaise: 100000,
        dueDate: '2027-01-15',
        lateFinePerDayPaise: 0,
        lateFineCapPaise: 0,
        academicYear: '2026-27',
      }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });

    await expect(
      manualMarkAsPaid(student, {
        studentFeeId: 'sf-1',
        method: FeePaymentMethod.CASH,
        manualReason: 'Attempting self-mark',
      }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
  });
});
