import { api, downloadProtectedFile } from '../../lib/api';

export interface OutpassRecord {
  id: string;
  type: 'DAY_OUTING' | 'LATE_NIGHT' | 'OVERNIGHT';
  destination?: string | null;
  fromDate: string;
  toDate: string;
  reason: string;
  emergencyContact?: string | null;
  parentContact?: string | null;
  parentConfirmStatus: 'NOT_REQUIRED' | 'PENDING' | 'CONFIRMED' | 'DECLINED';
  parentConfirmCode?: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  reviewReason?: string | null;
  actualExitAt?: string | null;
  actualEntryAt?: string | null;
  isLateReturn: boolean;
  lateMinutes: number;
  student?: { id: string; name: string; rollNumber?: string | null; email: string };
  hostel?: { id: string; name: string };
}

export const outpassApi = {
  list: async (params?: {
    status?: string;
    lateOnly?: boolean;
    outToday?: boolean;
  }): Promise<OutpassRecord[]> => (await api.get('/outpass', { params })).data.data,
  create: async (payload: {
    type: 'DAY_OUTING' | 'LATE_NIGHT' | 'OVERNIGHT';
    destination: string;
    fromDate: string;
    toDate: string;
    reason: string;
    emergencyContact: string;
    parentContact?: string;
  }) => (await api.post('/outpass', payload)).data.data,
  review: async (id: string, status: 'APPROVED' | 'REJECTED', reviewReason?: string) =>
    (await api.patch(`/outpass/${id}/review`, { status, reviewReason })).data.data,
  getQr: async (id: string) => (await api.get(`/outpass/${id}/qr`)).data.data,
  verify: async (token: string) => (await api.post('/outpass/verify', { token })).data.data,
  scan: async (payload: { token: string; direction: 'EXIT' | 'ENTRY'; note?: string }) =>
    (await api.post('/outpass/scan', payload)).data.data,
  getSummary: async () => (await api.get('/outpass/summary')).data.data,
  exportCsv: async () => downloadProtectedFile('/outpass/export', 'hostel-outpasses.csv'),
  parentConfirm: async (payload: {
    token: string;
    code?: string;
    decision: 'CONFIRMED' | 'DECLINED';
  }) => (await api.post('/outpass/parent-confirm', payload)).data.data,
};
