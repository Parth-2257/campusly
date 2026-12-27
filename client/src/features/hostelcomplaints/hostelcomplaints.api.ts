import { api } from '../../lib/api';

export interface HostelComplaintRecord {
  id: string;
  category: string;
  priority: string;
  title: string;
  description: string;
  status: string;
  photoKeys: string[];
  assignedToName?: string | null;
  expectedCompletionDate?: string | null;
  resolvedAt?: string | null;
  closedAt?: string | null;
  reopenCount: number;
  rating?: number | null;
  feedback?: string | null;
  createdAt: string;
  hostel?: { id: string; name: string };
  room?: { id: string; roomNumber: string } | null;
  student?: { id: string; name: string; rollNumber?: string | null };
  timelines: {
    id: string;
    fromStatus?: string | null;
    toStatus: string;
    note?: string | null;
    createdAt: string;
    actor?: { id: string; name: string; role: string } | null;
  }[];
  comments: {
    id: string;
    content: string;
    createdAt: string;
    author: { id: string; name: string; role: string };
  }[];
}

export const hostelComplaintsApi = {
  list: async (): Promise<HostelComplaintRecord[]> =>
    (await api.get('/hostelcomplaints')).data.data,
  create: async (formData: FormData) =>
    (
      await api.post('/hostelcomplaints', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
    ).data.data,
  assign: async (
    id: string,
    payload: { assignedToName: string; expectedCompletionDate: string; note?: string },
  ) => (await api.post(`/hostelcomplaints/${id}/assign`, payload)).data.data,
  updateStatus: async (id: string, payload: { status: string; note?: string }) =>
    (await api.patch(`/hostelcomplaints/${id}/status`, payload)).data.data,
  confirm: async (id: string, payload: { rating?: number; feedback?: string }) =>
    (await api.post(`/hostelcomplaints/${id}/confirm`, payload)).data.data,
  reopen: async (id: string, reason: string) =>
    (await api.post(`/hostelcomplaints/${id}/reopen`, { reason })).data.data,
  comment: async (id: string, content: string) =>
    (await api.post(`/hostelcomplaints/${id}/comments`, { content })).data.data,
  getSla: async () => (await api.get('/hostelcomplaints/sla')).data.data,
};
