import { api } from '../../lib/api';

export const hostelApi = {
  getMyHostel: async () => (await api.get('/hostel/my-hostel')).data.data,
  listHostels: async () => (await api.get('/hostel/hostels')).data.data,
  listRooms: async (hostelId?: string) =>
    (await api.get('/hostel/rooms', { params: { hostelId } })).data.data,
  listComplaints: async () => (await api.get('/hostel/complaints')).data.data,
  createComplaint: async (payload: {
    category: string;
    priority: string;
    title: string;
    description: string;
  }) => (await api.post('/hostel/complaints', payload)).data.data,
  updateComplaintStatus: async (id: string, status: string) =>
    (await api.patch(`/hostel/complaints/${id}/status`, { status })).data.data,
  listOutpasses: async () => (await api.get('/hostel/outpasses')).data.data,
  createOutpass: async (payload: { fromDate: string; toDate: string; reason: string }) =>
    (await api.post('/hostel/outpasses', payload)).data.data,
  reviewOutpass: async (id: string, status: 'APPROVED' | 'REJECTED', reviewReason?: string) =>
    (await api.patch(`/hostel/outpasses/${id}`, { status, reviewReason })).data.data,
  listVisitors: async () => (await api.get('/hostel/visitors')).data.data,
  getDashboard: async () => (await api.get('/hostel/dashboard')).data.data,
};
