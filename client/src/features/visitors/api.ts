import { api } from '../../lib/api';

export interface VisitorPassRecord {
  id: string;
  hostId: string;
  isWalkIn: boolean;
  isHostelVisit: boolean;
  visitorName: string;
  visitorPhone: string;
  purpose: string;
  visitDate: string;
  windowStart: string;
  windowEnd: string;
  peopleCount: number;
  vehicleNumber?: string | null;
  shortCode: string;
  status:
    | 'PENDING_HOST'
    | 'PENDING_WARDEN'
    | 'APPROVED'
    | 'REJECTED'
    | 'CHECKED_IN'
    | 'CHECKED_OUT'
    | 'EXPIRED'
    | 'CANCELLED';
  entryTime?: string | null;
  exitTime?: string | null;
  overstayFlagged: boolean;
  isOverstay?: boolean;
  isExpired?: boolean;
  host: { id: string; name: string; email: string; role: string };
}

export interface BlacklistEntry {
  id: string;
  visitorName: string;
  phone: string;
  reason: string;
  createdAt: string;
}

export const visitorsApi = {
  list: async (params?: { status?: string; search?: string }) => {
    const { data } = await api.get<{ data: VisitorPassRecord[] }>('/visitors', { params });
    return data.data;
  },
  exportCsv: async () => {
    const { data } = await api.get<Blob>('/visitors/export', { responseType: 'blob' });
    return data;
  },
  createPreRegistered: async (payload: {
    visitorName: string;
    visitorPhone: string;
    purpose: string;
    visitDate: string;
    windowStart: string;
    windowEnd: string;
    peopleCount: number;
    vehicleNumber?: string;
    isHostelVisit: boolean;
  }) => {
    const { data } = await api.post<{ data: VisitorPassRecord }>('/visitors', payload);
    return data.data;
  },
  createWalkIn: async (payload: {
    visitorName: string;
    visitorPhone: string;
    purpose: string;
    visitDate: string;
    windowStart: string;
    windowEnd: string;
    peopleCount: number;
    vehicleNumber?: string;
    isHostelVisit: boolean;
    hostEmail: string;
    gateName?: string;
  }) => {
    const { data } = await api.post<{ data: VisitorPassRecord }>('/visitors/walk-in', payload);
    return data.data;
  },
  hostReview: async (id: string, decision: 'APPROVE' | 'REJECT', rejectionReason?: string) => {
    const { data } = await api.patch(`/visitors/${id}/host-review`, { decision, rejectionReason });
    return data;
  },
  wardenReview: async (id: string, decision: 'APPROVE' | 'REJECT', rejectionReason?: string) => {
    const { data } = await api.patch(`/visitors/${id}/warden-review`, {
      decision,
      rejectionReason,
    });
    return data;
  },
  getQr: async (id: string) => {
    const { data } = await api.get<{
      data: {
        id: string;
        shortCode: string;
        token: string;
        qrDataUrl: string;
        visitorName: string;
        purpose: string;
        windowStart: string;
        windowEnd: string;
        host: { name: string; email: string };
      };
    }>(`/visitors/${id}/qr`);
    return data.data;
  },
  verify: async (codeOrToken: string) => {
    const { data } = await api.post<{
      data: {
        valid: boolean;
        reason?: string;
        blacklisted?: { reason: string } | null;
        isExpired?: boolean;
        isOverstay?: boolean;
        pass: VisitorPassRecord | null;
      };
    }>('/visitors/verify', { codeOrToken });
    return data.data;
  },
  checkIn: async (id: string, gateName = 'Main Gate') => {
    const { data } = await api.post(`/visitors/${id}/check-in`, { gateName });
    return data;
  },
  checkOut: async (id: string, gateName = 'Main Gate') => {
    const { data } = await api.post(`/visitors/${id}/check-out`, { gateName });
    return data;
  },
  listBlacklist: async () => {
    const { data } = await api.get<{ data: BlacklistEntry[] }>('/visitors/blacklist');
    return data.data;
  },
  addBlacklist: async (payload: { visitorName: string; phone: string; reason: string }) => {
    const { data } = await api.post('/visitors/blacklist', payload);
    return data;
  },
  removeBlacklist: async (id: string) => {
    const { data } = await api.delete(`/visitors/blacklist/${id}`);
    return data;
  },
};
