import crypto from 'node:crypto';
import { FeePaymentMethod, FeePaymentStatus, Role, StudentFeeStatus } from '@prisma/client';
import { prisma } from '../../config/db.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import { registerScheduledJob } from '../../utils/jobRunner.util.js';
import { generateSimplePdf } from '../../utils/pdf.util.js';
import { notify } from '../notifications/notifications.service.js';
import { getPaymentProvider, type PaymentProvider } from './payment.provider.js';
import type {
  AssignFeeInput,
  CreateFeeStructureInput,
  InitiatePaymentInput,
  ManualMarkPaidInput,
  VerifyPaymentInput,
} from './fees.validation.js';

export function calculateLateFinePaise(
  dueDate: Date,
  now: Date,
  perDayPaise: number,
  capPaise: number,
): number {
  if (perDayPaise <= 0) return 0;
  const dueUtc = Date.UTC(dueDate.getUTCFullYear(), dueDate.getUTCMonth(), dueDate.getUTCDate());
  const nowUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const overdueDays = Math.floor((nowUtc - dueUtc) / (1000 * 60 * 60 * 24));
  if (overdueDays <= 0) return 0;
  const rawFine = overdueDays * perDayPaise;
  return capPaise > 0 ? Math.min(rawFine, capPaise) : rawFine;
}

export function generateReceiptNumber(now: Date = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `CMP-RCP-${y}${m}${d}-${suffix}`;
}

export function formatPaiseToInr(paise: number): string {
  const rupees = Math.floor(paise / 100);
  const remPaise = Math.abs(paise % 100);
  return `INR ${rupees.toLocaleString('en-IN')}.${String(remPaise).padStart(2, '0')}`;
}

function assertAdmin(authUser: AuthUser) {
  if (authUser.role !== Role.ADMIN) {
    throw new AppError('Only admins can manage fee structures and collections', 403, 'FORBIDDEN');
  }
}

export async function createFeeStructure(authUser: AuthUser, input: CreateFeeStructureInput) {
  assertAdmin(authUser);

  if (input.departmentId) {
    const dept = await prisma.department.findUnique({ where: { id: input.departmentId } });
    if (!dept) throw new AppError('Department not found', 404, 'DEPARTMENT_NOT_FOUND');
  }

  return prisma.feeStructure.create({
    data: {
      name: input.name,
      description: input.description ?? null,
      departmentId: input.departmentId ?? null,
      semester: input.semester ?? null,
      category: input.category,
      amountPaise: input.amountPaise,
      dueDate: new Date(input.dueDate),
      lateFinePerDayPaise: input.lateFinePerDayPaise,
      lateFineCapPaise: input.lateFineCapPaise,
      academicYear: input.academicYear,
      createdById: authUser.id,
    },
    include: {
      department: { select: { id: true, code: true, name: true } },
      _count: { select: { studentFees: true } },
    },
  });
}

export async function listFeeStructures(authUser: AuthUser) {
  assertAdmin(authUser);
  return prisma.feeStructure.findMany({
    orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
    include: {
      department: { select: { id: true, code: true, name: true } },
      _count: { select: { studentFees: true } },
    },
  });
}

export async function assignFeeStructure(
  authUser: AuthUser,
  feeStructureId: string,
  input: AssignFeeInput,
) {
  assertAdmin(authUser);

  const structure = await prisma.feeStructure.findUnique({
    where: { id: feeStructureId },
  });
  if (!structure) {
    throw new AppError('Fee structure not found', 404, 'FEE_STRUCTURE_NOT_FOUND');
  }

  let targetStudentIds: string[] = [];

  if (input.studentIds && input.studentIds.length > 0) {
    const students = await prisma.user.findMany({
      where: { id: { in: input.studentIds }, role: Role.STUDENT, isActive: true },
      select: { id: true },
    });
    targetStudentIds = students.map((s) => s.id);
  } else {
    const deptId = input.departmentId !== undefined ? input.departmentId : structure.departmentId;
    const sem = input.semester !== undefined ? input.semester : structure.semester;
    const students = await prisma.user.findMany({
      where: {
        role: Role.STUDENT,
        isActive: true,
        ...(deptId ? { departmentId: deptId } : {}),
        ...(sem ? { semester: sem } : {}),
      },
      select: { id: true },
    });
    targetStudentIds = students.map((s) => s.id);
  }

  if (targetStudentIds.length === 0) {
    return { assignedCount: 0, totalMatching: 0 };
  }

  const created = await prisma.studentFee.createMany({
    data: targetStudentIds.map((studentId) => ({
      feeStructureId: structure.id,
      studentId,
      amountPaise: structure.amountPaise,
      dueDate: structure.dueDate,
      status: StudentFeeStatus.PENDING,
    })),
    skipDuplicates: true,
  });

  if (created.count > 0) {
    void notify(targetStudentIds, {
      type: 'FEE',
      title: `New Fee Assigned: ${structure.name}`,
      body: `Amount ${formatPaiseToInr(structure.amountPaise)} due by ${structure.dueDate.toISOString().slice(0, 10)}.`,
      link: '/fees',
      metadata: { feeStructureId: structure.id },
    }).catch(() => {});
  }

  return { assignedCount: created.count, totalMatching: targetStudentIds.length };
}

export async function getMyFees(authUser: AuthUser) {
  const now = new Date();
  const items = await prisma.studentFee.findMany({
    where: { studentId: authUser.id },
    orderBy: [{ dueDate: 'asc' }],
    include: {
      feeStructure: {
        include: { department: { select: { code: true, name: true } } },
      },
      payments: {
        where: { status: FeePaymentStatus.COMPLETED },
        orderBy: { paidAt: 'desc' },
      },
    },
  });

  let totalDuePaise = 0;
  let totalPaidPaise = 0;
  let totalLateFinePaise = 0;
  let overdueCount = 0;

  const enriched = items.map((item) => {
    const isPaid = item.status === StudentFeeStatus.PAID || item.status === StudentFeeStatus.WAIVED;
    const computedLateFine = isPaid
      ? item.lateFinePaise
      : calculateLateFinePaise(
          item.dueDate,
          now,
          item.feeStructure.lateFinePerDayPaise,
          item.feeStructure.lateFineCapPaise,
        );
    const totalPayablePaise = item.amountPaise + computedLateFine;
    const balancePaise = Math.max(0, totalPayablePaise - item.paidPaise);
    const isOverdue = !isPaid && balancePaise > 0 && item.dueDate < now;

    totalPaidPaise += item.paidPaise;
    totalDuePaise += balancePaise;
    totalLateFinePaise += computedLateFine;
    if (isOverdue) overdueCount += 1;

    return {
      ...item,
      computedLateFinePaise: computedLateFine,
      totalPayablePaise,
      balancePaise,
      isOverdue,
      effectiveStatus: isOverdue ? StudentFeeStatus.OVERDUE : item.status,
    };
  });

  return {
    summary: {
      totalDuePaise,
      totalPaidPaise,
      totalLateFinePaise,
      overdueCount,
      totalItems: enriched.length,
    },
    items: enriched,
  };
}

export async function initiateFeePayment(
  authUser: AuthUser,
  input: InitiatePaymentInput,
  providerOverride?: PaymentProvider,
) {
  const studentFee = await prisma.studentFee.findUnique({
    where: { id: input.studentFeeId },
    include: { feeStructure: true },
  });

  if (!studentFee) {
    throw new AppError('Fee record not found', 404, 'STUDENT_FEE_NOT_FOUND');
  }
  if (studentFee.studentId !== authUser.id && authUser.role !== Role.ADMIN) {
    throw new AppError('You can only pay your own fees', 403, 'FORBIDDEN');
  }

  // Idempotent return if same idempotencyKey already initiated
  if (input.idempotencyKey) {
    const existing = await prisma.feePayment.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
    });
    if (existing) {
      if (existing.studentId !== authUser.id && authUser.role !== Role.ADMIN) {
        throw new AppError('Forbidden', 403, 'FORBIDDEN');
      }
      return {
        paymentId: existing.id,
        orderId: existing.gatewayOrderId,
        amountPaise: existing.amountPaise,
        lateFinePaise: existing.lateFinePaise,
        currency: 'INR' as const,
        provider: existing.provider,
        status: existing.status,
        receiptNumber: existing.receiptNumber,
        idempotentReplay: true,
        isTestMode: true as const,
      };
    }
  }

  const now = new Date();
  const lateFinePaise = calculateLateFinePaise(
    studentFee.dueDate,
    now,
    studentFee.feeStructure.lateFinePerDayPaise,
    studentFee.feeStructure.lateFineCapPaise,
  );
  const balancePaise = studentFee.amountPaise + lateFinePaise - studentFee.paidPaise;
  if (balancePaise <= 0 || studentFee.status === StudentFeeStatus.PAID) {
    throw new AppError('This fee is already fully paid', 409, 'FEE_ALREADY_PAID');
  }

  const provider = providerOverride ?? getPaymentProvider();
  const order = await provider.createOrder({
    amountPaise: balancePaise,
    currency: 'INR',
    receiptRef: `fee_${studentFee.id}`,
    notes: {
      studentFeeId: studentFee.id,
      studentId: studentFee.studentId,
    },
  });

  const payment = await prisma.feePayment.create({
    data: {
      studentFeeId: studentFee.id,
      studentId: studentFee.studentId,
      amountPaise: balancePaise,
      lateFinePaise,
      method:
        provider.name === 'razorpay' ? FeePaymentMethod.RAZORPAY : FeePaymentMethod.MOCK_GATEWAY,
      status: FeePaymentStatus.INITIATED,
      provider: provider.name,
      gatewayOrderId: order.orderId,
      idempotencyKey: input.idempotencyKey ?? null,
    },
  });

  return {
    paymentId: payment.id,
    orderId: order.orderId,
    amountPaise: order.amountPaise,
    lateFinePaise,
    currency: order.currency,
    provider: order.provider,
    keyId: order.keyId,
    status: payment.status,
    isTestMode: order.isTestMode,
    ...(order.mockTestPayload ? { mockTestPayload: order.mockTestPayload } : {}),
  };
}

export async function verifyFeePayment(
  authUser: AuthUser,
  input: VerifyPaymentInput,
  providerOverride?: PaymentProvider,
) {
  const payment = await prisma.feePayment.findUnique({
    where: { gatewayOrderId: input.orderId },
    include: {
      studentFee: { include: { feeStructure: true } },
    },
  });

  if (!payment) {
    throw new AppError('Payment order not found', 404, 'PAYMENT_ORDER_NOT_FOUND');
  }

  if (payment.studentId !== authUser.id && authUser.role !== Role.ADMIN) {
    throw new AppError('You are not authorized to confirm this payment', 403, 'FORBIDDEN');
  }

  // Idempotent confirmation: if already completed, return without double-crediting
  if (payment.status === FeePaymentStatus.COMPLETED) {
    return {
      payment,
      idempotentReplay: true,
    };
  }

  const provider = providerOverride ?? getPaymentProvider();
  const isValid = provider.verifySignature(input.orderId, input.paymentId, input.signature);

  if (!isValid) {
    throw new AppError('Payment signature verification failed', 400, 'INVALID_PAYMENT_SIGNATURE');
  }

  const receiptNumber = generateReceiptNumber();
  const now = new Date();

  const updated = await prisma.$transaction(async (tx) => {
    const freshPayment = await tx.feePayment.findUnique({ where: { id: payment.id } });
    if (freshPayment?.status === FeePaymentStatus.COMPLETED) {
      return freshPayment;
    }

    const completed = await tx.feePayment.update({
      where: { id: payment.id },
      data: {
        status: FeePaymentStatus.COMPLETED,
        gatewayPaymentId: input.paymentId,
        gatewaySignature: input.signature,
        receiptNumber,
        paidAt: now,
      },
    });

    const sf = await tx.studentFee.findUnique({ where: { id: payment.studentFeeId } });
    if (sf) {
      const nextPaid = sf.paidPaise + payment.amountPaise;
      const totalRequired = sf.amountPaise + payment.lateFinePaise;
      const nextStatus =
        nextPaid >= totalRequired ? StudentFeeStatus.PAID : StudentFeeStatus.PARTIAL;

      await tx.studentFee.update({
        where: { id: sf.id },
        data: {
          paidPaise: nextPaid,
          lateFinePaise: payment.lateFinePaise,
          status: nextStatus,
        },
      });
    }

    return completed;
  });

  void notify([payment.studentId], {
    type: 'FEE',
    title: `Fee Payment Confirmed (${updated.receiptNumber})`,
    body: `Payment of ${formatPaiseToInr(updated.amountPaise)} for ${payment.studentFee.feeStructure.name} succeeded.`,
    link: '/fees',
    metadata: { paymentId: updated.id, receiptNumber: updated.receiptNumber },
  }).catch(() => {});

  return {
    payment: updated,
    idempotentReplay: false,
  };
}

export async function generateReceiptPdf(authUser: AuthUser, paymentId: string) {
  const payment = await prisma.feePayment.findUnique({
    where: { id: paymentId },
    include: {
      student: {
        include: { department: { select: { code: true, name: true } } },
      },
      studentFee: {
        include: { feeStructure: true },
      },
    },
  });

  if (!payment) {
    throw new AppError('Payment record not found', 404, 'PAYMENT_NOT_FOUND');
  }
  if (payment.studentId !== authUser.id && authUser.role !== Role.ADMIN) {
    throw new AppError('You can only download your own receipts', 403, 'FORBIDDEN');
  }
  if (payment.status !== FeePaymentStatus.COMPLETED || !payment.receiptNumber) {
    throw new AppError(
      'Receipt is only available for completed payments',
      400,
      'PAYMENT_NOT_COMPLETED',
    );
  }

  const basePaidPaise = Math.max(0, payment.amountPaise - payment.lateFinePaise);
  const buffer = generateSimplePdf({
    title: 'OFFICIAL FEE PAYMENT RECEIPT',
    subtitle: `Receipt No: ${payment.receiptNumber}`,
    badge: 'PAID',
    metadata: [
      { label: 'Receipt Number', value: payment.receiptNumber },
      {
        label: 'Payment Date',
        value: (payment.paidAt ?? payment.createdAt).toISOString().slice(0, 10),
      },
      { label: 'Student Name', value: payment.student.name },
      {
        label: 'Roll / Enroll No',
        value:
          payment.student.enrollmentNumber ||
          payment.student.rollNumber ||
          payment.student.id.slice(0, 10),
      },
      {
        label: 'Department',
        value: payment.student.department
          ? `${payment.student.department.code} - ${payment.student.department.name}`
          : 'General',
      },
      { label: 'Payment Method', value: `${payment.method} (${payment.provider.toUpperCase()})` },
      {
        label: 'Transaction Ref',
        value: payment.gatewayPaymentId || payment.manualReference || payment.id.slice(0, 14),
      },
      { label: 'Academic Year', value: payment.studentFee.feeStructure.academicYear },
    ],
    table: {
      columns: [
        { header: 'Fee Description', width: 220 },
        { header: 'Category', width: 90 },
        { header: 'Amount', width: 120 },
      ],
      rows: [
        [
          payment.studentFee.feeStructure.name,
          payment.studentFee.feeStructure.category,
          formatPaiseToInr(basePaidPaise),
        ],
        ...(payment.lateFinePaise > 0
          ? [['Late Payment Fine', 'PENALTY', formatPaiseToInr(payment.lateFinePaise)]]
          : []),
      ],
    },
    summaryLines: [
      { label: 'Total Paid', value: formatPaiseToInr(payment.amountPaise), highlight: true },
      { label: 'Payment Status', value: 'COMPLETED' },
    ],
    footerNote: `Electronic fee receipt ${payment.receiptNumber} • Campusly Accounts Office`,
  });

  return {
    buffer,
    filename: `receipt-${payment.receiptNumber}.pdf`,
  };
}

export async function manualMarkAsPaid(authUser: AuthUser, input: ManualMarkPaidInput) {
  assertAdmin(authUser);

  const studentFee = await prisma.studentFee.findUnique({
    where: { id: input.studentFeeId },
    include: {
      feeStructure: true,
      student: { select: { id: true, name: true, email: true } },
    },
  });

  if (!studentFee) {
    throw new AppError('Student fee record not found', 404, 'STUDENT_FEE_NOT_FOUND');
  }

  const now = new Date();
  const lateFinePaise = calculateLateFinePaise(
    studentFee.dueDate,
    now,
    studentFee.feeStructure.lateFinePerDayPaise,
    studentFee.feeStructure.lateFineCapPaise,
  );
  const remainingPaise = Math.max(0, studentFee.amountPaise + lateFinePaise - studentFee.paidPaise);
  if (remainingPaise <= 0 || studentFee.status === StudentFeeStatus.PAID) {
    throw new AppError('This fee is already fully paid', 409, 'FEE_ALREADY_PAID');
  }

  const payAmountPaise = input.amountPaise ?? remainingPaise;
  const receiptNumber = generateReceiptNumber(now);

  const payment = await prisma.$transaction(async (tx) => {
    const created = await tx.feePayment.create({
      data: {
        studentFeeId: studentFee.id,
        studentId: studentFee.studentId,
        amountPaise: payAmountPaise,
        lateFinePaise,
        method: input.method,
        status: FeePaymentStatus.COMPLETED,
        provider: 'manual',
        receiptNumber,
        manualReference: input.manualReference ?? null,
        manualReason: input.manualReason,
        recordedById: authUser.id,
        paidAt: now,
      },
    });

    const nextPaid = studentFee.paidPaise + payAmountPaise;
    const totalRequired = studentFee.amountPaise + lateFinePaise;
    const nextStatus = nextPaid >= totalRequired ? StudentFeeStatus.PAID : StudentFeeStatus.PARTIAL;

    await tx.studentFee.update({
      where: { id: studentFee.id },
      data: {
        paidPaise: nextPaid,
        lateFinePaise,
        status: nextStatus,
      },
    });

    await tx.adminAuditLog.create({
      data: {
        actorId: authUser.id,
        action: 'FEE_MANUAL_PAYMENT',
        entityType: 'FeePayment',
        entityId: created.id,
        summary: `Marked ${formatPaiseToInr(payAmountPaise)} paid (${input.method}) for ${studentFee.student.name} — ${input.manualReason}`,
        metadata: {
          studentFeeId: studentFee.id,
          receiptNumber,
          method: input.method,
          amountPaise: payAmountPaise,
          manualReference: input.manualReference ?? null,
          manualReason: input.manualReason,
        },
      },
    });

    return created;
  });

  void notify([studentFee.studentId], {
    type: 'FEE',
    title: `Manual Fee Payment Recorded (${receiptNumber})`,
    body: `${formatPaiseToInr(payAmountPaise)} recorded via ${input.method} for ${studentFee.feeStructure.name}.`,
    link: '/fees',
    metadata: { paymentId: payment.id, receiptNumber },
  }).catch(() => {});

  return payment;
}

export async function getAdminFeeDashboard(authUser: AuthUser) {
  assertAdmin(authUser);
  const now = new Date();

  const [allStudentFees, recentPayments, departments] = await Promise.all([
    prisma.studentFee.findMany({
      include: {
        feeStructure: { include: { department: { select: { id: true, code: true, name: true } } } },
        student: {
          select: {
            id: true,
            name: true,
            email: true,
            rollNumber: true,
            semester: true,
            department: { select: { id: true, code: true, name: true } },
          },
        },
      },
      orderBy: { dueDate: 'asc' },
    }),
    prisma.feePayment.findMany({
      where: { status: FeePaymentStatus.COMPLETED },
      orderBy: { paidAt: 'desc' },
      take: 25,
      include: {
        student: { select: { id: true, name: true, email: true, rollNumber: true } },
        studentFee: { include: { feeStructure: { select: { name: true, category: true } } } },
        recordedBy: { select: { id: true, name: true } },
      },
    }),
    prisma.department.findMany({ select: { id: true, code: true, name: true } }),
  ]);

  let totalCollectedPaise = 0;
  let totalPendingPaise = 0;
  let overdueCount = 0;

  const deptPendingMap = new Map<
    string,
    { code: string; name: string; pendingPaise: number; studentCount: number }
  >();
  for (const d of departments) {
    deptPendingMap.set(d.id, { code: d.code, name: d.name, pendingPaise: 0, studentCount: 0 });
  }

  const defaulters: Array<{
    studentFeeId: string;
    studentId: string;
    studentName: string;
    studentEmail: string;
    rollNumber: string | null;
    departmentCode: string;
    feeName: string;
    category: string;
    dueDate: Date;
    amountPaise: number;
    paidPaise: number;
    lateFinePaise: number;
    balancePaise: number;
    isOverdue: boolean;
  }> = [];

  for (const sf of allStudentFees) {
    totalCollectedPaise += sf.paidPaise;
    const isPaid = sf.status === StudentFeeStatus.PAID || sf.status === StudentFeeStatus.WAIVED;
    if (isPaid) continue;

    const lateFine = calculateLateFinePaise(
      sf.dueDate,
      now,
      sf.feeStructure.lateFinePerDayPaise,
      sf.feeStructure.lateFineCapPaise,
    );
    const balance = Math.max(0, sf.amountPaise + lateFine - sf.paidPaise);
    if (balance <= 0) continue;

    totalPendingPaise += balance;
    const isOverdue = sf.dueDate < now;
    if (isOverdue) overdueCount += 1;

    const deptId = sf.student.department?.id ?? sf.feeStructure.department?.id;
    if (deptId && deptPendingMap.has(deptId)) {
      const entry = deptPendingMap.get(deptId)!;
      entry.pendingPaise += balance;
      entry.studentCount += 1;
    }

    defaulters.push({
      studentFeeId: sf.id,
      studentId: sf.student.id,
      studentName: sf.student.name,
      studentEmail: sf.student.email,
      rollNumber: sf.student.rollNumber,
      departmentCode: sf.student.department?.code ?? 'GEN',
      feeName: sf.feeStructure.name,
      category: sf.feeStructure.category,
      dueDate: sf.dueDate,
      amountPaise: sf.amountPaise,
      paidPaise: sf.paidPaise,
      lateFinePaise: lateFine,
      balancePaise: balance,
      isOverdue,
    });
  }

  return {
    summary: {
      totalCollectedPaise,
      totalPendingPaise,
      overdueCount,
      defaultersCount: defaulters.length,
    },
    pendingByDepartment: Array.from(deptPendingMap.values()),
    recentPayments,
    defaulters,
    departments,
  };
}

export async function exportDefaultersCsv(authUser: AuthUser): Promise<string> {
  const dashboard = await getAdminFeeDashboard(authUser);
  const headers = [
    'Roll Number',
    'Student Name',
    'Email',
    'Department',
    'Fee Name',
    'Category',
    'Due Date',
    'Amount (INR)',
    'Paid (INR)',
    'Late Fine (INR)',
    'Balance (INR)',
    'Overdue',
  ];
  const rows = dashboard.defaulters.map((d) => [
    d.rollNumber ?? '',
    `"${d.studentName.replace(/"/g, '""')}"`,
    d.studentEmail,
    d.departmentCode,
    `"${d.feeName.replace(/"/g, '""')}"`,
    d.category,
    d.dueDate.toISOString().slice(0, 10),
    (d.amountPaise / 100).toFixed(2),
    (d.paidPaise / 100).toFixed(2),
    (d.lateFinePaise / 100).toFixed(2),
    (d.balancePaise / 100).toFixed(2),
    d.isOverdue ? 'YES' : 'NO',
  ]);
  return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

export async function dispatchFeeDueReminders() {
  const now = new Date();
  const in3Days = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
  const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const dueItems = await prisma.studentFee.findMany({
    where: {
      status: {
        in: [StudentFeeStatus.PENDING, StudentFeeStatus.PARTIAL, StudentFeeStatus.OVERDUE],
      },
      dueDate: { lte: in3Days },
      OR: [{ lastReminderAt: null }, { lastReminderAt: { lt: oneDayAgo } }],
    },
    include: { feeStructure: { select: { name: true } } },
  });

  for (const item of dueItems) {
    const overdue = item.dueDate < now;
    await notify([item.studentId], {
      type: 'FEE',
      title: overdue
        ? `Overdue Fee Reminder: ${item.feeStructure.name}`
        : `Upcoming Fee Due: ${item.feeStructure.name}`,
      body: `Due date: ${item.dueDate.toISOString().slice(0, 10)}. Please clear your pending dues.`,
      link: '/fees',
      metadata: { studentFeeId: item.id },
    }).catch(() => {});

    await prisma.studentFee.update({
      where: { id: item.id },
      data: { lastReminderAt: now },
    });
  }
}

export function startFeeReminderCron() {
  registerScheduledJob({
    name: 'fee-reminders',
    intervalMs: 6 * 60 * 60 * 1000,
    intervalEnvVar: 'CRON_FEE_INTERVAL_MS',
    enabledEnvVar: 'CRON_FEE_ENABLED',
    run: dispatchFeeDueReminders,
  });
}
