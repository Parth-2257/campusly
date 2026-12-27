import { api, downloadProtectedFile, type ApiResponse } from '../../lib/api';

export type FeeCategory = 'TUITION' | 'HOSTEL' | 'LIBRARY' | 'EXAM' | 'LAB' | 'TRANSPORT' | 'OTHER';
export type StudentFeeStatus = 'PENDING' | 'PARTIAL' | 'PAID' | 'OVERDUE' | 'WAIVED';

export interface FeePaymentRecord {
  id: string;
  studentFeeId: string;
  amountPaise: number;
  lateFinePaise: number;
  method: string;
  status: string;
  provider: string;
  gatewayOrderId?: string | null;
  gatewayPaymentId?: string | null;
  receiptNumber?: string | null;
  manualReference?: string | null;
  manualReason?: string | null;
  paidAt?: string | null;
  createdAt: string;
  student?: { id: string; name: string; email: string; rollNumber?: string | null };
  studentFee?: { feeStructure: { name: string; category: FeeCategory } };
  recordedBy?: { id: string; name: string } | null;
}

export interface StudentFeeItem {
  id: string;
  amountPaise: number;
  paidPaise: number;
  lateFinePaise: number;
  computedLateFinePaise: number;
  totalPayablePaise: number;
  balancePaise: number;
  isOverdue: boolean;
  effectiveStatus: StudentFeeStatus;
  dueDate: string;
  feeStructure: {
    id: string;
    name: string;
    description?: string | null;
    category: FeeCategory;
    academicYear: string;
    lateFinePerDayPaise: number;
    lateFineCapPaise: number;
    department?: { code: string; name: string } | null;
  };
  payments: FeePaymentRecord[];
}

export interface MyFeesResponse {
  summary: {
    totalDuePaise: number;
    totalPaidPaise: number;
    totalLateFinePaise: number;
    overdueCount: number;
    totalItems: number;
  };
  items: StudentFeeItem[];
}

export interface FeeStructureItem {
  id: string;
  name: string;
  description?: string | null;
  departmentId?: string | null;
  semester?: number | null;
  category: FeeCategory;
  amountPaise: number;
  dueDate: string;
  lateFinePerDayPaise: number;
  lateFineCapPaise: number;
  academicYear: string;
  department?: { id: string; code: string; name: string } | null;
  _count: { studentFees: number };
}

export interface AdminFeeDashboard {
  summary: {
    totalCollectedPaise: number;
    totalPendingPaise: number;
    overdueCount: number;
    defaultersCount: number;
  };
  pendingByDepartment: Array<{
    code: string;
    name: string;
    pendingPaise: number;
    studentCount: number;
  }>;
  recentPayments: FeePaymentRecord[];
  defaulters: Array<{
    studentFeeId: string;
    studentId: string;
    studentName: string;
    studentEmail: string;
    rollNumber?: string | null;
    departmentCode: string;
    feeName: string;
    category: FeeCategory;
    dueDate: string;
    amountPaise: number;
    paidPaise: number;
    lateFinePaise: number;
    balancePaise: number;
    isOverdue: boolean;
  }>;
  departments: Array<{ id: string; code: string; name: string }>;
}

export interface InitiatedPaymentOrder {
  paymentId: string;
  orderId: string;
  amountPaise: number;
  lateFinePaise: number;
  currency: 'INR';
  provider: 'razorpay' | 'mock';
  keyId: string | null;
  status: string;
  isTestMode: true;
  mockTestPayload?: {
    paymentId: string;
    signature: string;
  };
}

export function formatPaise(paise: number): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
  }).format(rupees);
}

export async function fetchMyFees() {
  const res = await api.get<ApiResponse<MyFeesResponse>>('/fees/my');
  return res.data.data;
}

export async function initiatePayment(payload: { studentFeeId: string; idempotencyKey?: string }) {
  const res = await api.post<ApiResponse<InitiatedPaymentOrder>>(
    '/fees/payments/initiate',
    payload,
  );
  return res.data.data;
}

export async function verifyPayment(payload: {
  orderId: string;
  paymentId: string;
  signature: string;
}) {
  const res = await api.post<ApiResponse<{ payment: FeePaymentRecord; idempotentReplay: boolean }>>(
    '/fees/payments/verify',
    payload,
  );
  return res.data.data;
}

export async function downloadFeeReceipt(paymentId: string, receiptNumber?: string | null) {
  await downloadProtectedFile(
    `/fees/payments/${paymentId}/receipt`,
    `receipt-${receiptNumber || paymentId.slice(0, 8)}.pdf`,
  );
}

export async function fetchFeeStructures() {
  const res = await api.get<ApiResponse<FeeStructureItem[]>>('/fees/structures');
  return res.data.data;
}

export async function createFeeStructure(payload: {
  name: string;
  description?: string;
  departmentId?: string | null;
  semester?: number | null;
  category: FeeCategory;
  amountPaise: number;
  dueDate: string;
  lateFinePerDayPaise: number;
  lateFineCapPaise: number;
  academicYear: string;
}) {
  const res = await api.post<ApiResponse<FeeStructureItem>>('/fees/structures', payload);
  return res.data.data;
}

export async function assignFeeStructure(
  id: string,
  payload: { assignAllMatching?: boolean; departmentId?: string | null; semester?: number | null },
) {
  const res = await api.post<ApiResponse<{ assignedCount: number; totalMatching: number }>>(
    `/fees/structures/${id}/assign`,
    payload,
  );
  return res.data.data;
}

export async function fetchAdminFeeDashboard() {
  const res = await api.get<ApiResponse<AdminFeeDashboard>>('/fees/admin/dashboard');
  return res.data.data;
}

export async function manualMarkFeePaid(payload: {
  studentFeeId: string;
  method: 'CASH' | 'CHEQUE';
  manualReference?: string;
  manualReason: string;
}) {
  const res = await api.post<ApiResponse<FeePaymentRecord>>('/fees/admin/manual-payment', payload);
  return res.data.data;
}

export async function exportDefaultersCsv() {
  await downloadProtectedFile('/fees/admin/defaulters.csv', 'fee-defaulters.csv');
}

export async function sendFeeDueReminders() {
  const res = await api.post<ApiResponse<unknown>>('/fees/admin/send-reminders');
  return res.data;
}
