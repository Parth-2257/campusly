import { api, downloadProtectedFile } from '../../lib/api';

export interface HostelSummary {
  id: string;
  name: string;
  type: 'BOYS' | 'GIRLS' | 'COED';
  address?: string | null;
  rules?: string | null;
  warden?: { id: string; name: string; email: string; phone?: string | null } | null;
  blocks?: { id: string; name: string; code?: string | null }[];
  _count?: { blocks: number; floors: number; rooms: number; allocations: number };
}

export interface RoomRecord {
  id: string;
  hostelId: string;
  blockId?: string | null;
  floorId: string;
  roomNumber: string;
  capacity: number;
  type: string;
  amenities: string[];
  fee?: number | null;
  status: 'AVAILABLE' | 'FULL' | 'MAINTENANCE';
  hostel?: { id: string; name: string; type: string };
  block?: { id: string; name: string; code?: string | null } | null;
  floor?: { id: string; floorNumber: number; name?: string | null };
  beds: { id: string; bedNumber: string; isOccupied: boolean }[];
  _count?: { allocations: number };
}

export interface ApplicationRecord {
  id: string;
  preferredHostelId?: string | null;
  preferredRoomType?: string | null;
  notes?: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  reviewReason?: string | null;
  createdAt: string;
  student?: {
    id: string;
    name: string;
    email: string;
    rollNumber?: string | null;
    gender?: string | null;
    year?: number | null;
    department?: { code: string; name: string } | null;
  };
  preferredHostel?: { id: string; name: string; type: string } | null;
  allocatedRoom?: { id: string; roomNumber: string; type: string } | null;
}

export interface AllocationRecord {
  id: string;
  allocatedAt: string;
  hostel: { id: string; name: string; type: string };
  room: {
    id: string;
    roomNumber: string;
    type: string;
    fee?: number | null;
    block?: { id: string; name: string } | null;
  };
  bed?: { id: string; bedNumber: string } | null;
  student: {
    id: string;
    name: string;
    email: string;
    rollNumber?: string | null;
    phone?: string | null;
    year?: number | null;
    department?: { code: string; name: string } | null;
  };
}

export interface WardenDashboardData {
  totalBeds: number;
  occupiedBeds: number;
  vacantBeds: number;
  occupancyRate: number;
  openComplaints: number;
  pendingOutpasses: number;
  pendingRoomChanges: number;
  pendingApplications: number;
  occupancyByHostel: {
    hostelId: string;
    hostelName: string;
    type: string;
    totalBeds: number;
    occupiedBeds: number;
    vacantBeds: number;
    occupancyRate: number;
    blocks: {
      blockId: string;
      blockName: string;
      totalBeds: number;
      occupiedBeds: number;
      vacantBeds: number;
      occupancyRate: number;
    }[];
  }[];
}

export const hostelApi = {
  getMyHostel: async () => (await api.get('/hostel/my-hostel')).data.data,
  listHostels: async (): Promise<HostelSummary[]> => (await api.get('/hostel/hostels')).data.data,
  createHostel: async (payload: {
    name: string;
    type: 'BOYS' | 'GIRLS' | 'COED';
    address?: string;
    rules?: string;
  }) => (await api.post('/hostel/hostels', payload)).data.data,
  listBlocks: async (hostelId?: string) =>
    (await api.get('/hostel/blocks', { params: { hostelId } })).data.data,
  createBlock: async (payload: { hostelId: string; name: string; code?: string }) =>
    (await api.post('/hostel/blocks', payload)).data.data,
  listFloors: async (hostelId?: string) =>
    (await api.get('/hostel/floors', { params: { hostelId } })).data.data,
  createFloor: async (payload: {
    hostelId: string;
    blockId?: string;
    floorNumber: number;
    name?: string;
  }) => (await api.post('/hostel/floors', payload)).data.data,
  listRooms: async (hostelId?: string): Promise<RoomRecord[]> =>
    (await api.get('/hostel/rooms', { params: { hostelId } })).data.data,
  createRoom: async (payload: {
    hostelId: string;
    blockId?: string;
    floorId: string;
    roomNumber: string;
    capacity: number;
    type: string;
    amenities?: string[];
    fee?: number;
  }) => (await api.post('/hostel/rooms', payload)).data.data,
  listStudents: async (search?: string) =>
    (await api.get('/hostel/students', { params: { search } })).data.data,
  listAllocations: async (hostelId?: string): Promise<AllocationRecord[]> =>
    (await api.get('/hostel/allocations', { params: { hostelId } })).data.data,
  allocateStudent: async (payload: {
    hostelId: string;
    roomId: string;
    bedId?: string;
    studentId: string;
  }) => (await api.post('/hostel/allocations', payload)).data.data,
  vacateStudent: async (
    id: string,
    payload: {
      clearanceChecklist?: {
        keysReturned: boolean;
        furnitureIntact: boolean;
        duesCleared: boolean;
        roomCleaned: boolean;
      };
      checkoutNote?: string;
    },
  ) => (await api.post(`/hostel/allocations/${id}/vacate`, payload)).data.data,
  exportResidentsCsv: async (hostelId?: string) =>
    downloadProtectedFile(
      hostelId
        ? `/hostel/residents/export?hostelId=${encodeURIComponent(hostelId)}`
        : '/hostel/residents/export',
      'hostel-residents.csv',
    ),
  listApplications: async (hostelId?: string): Promise<ApplicationRecord[]> =>
    (await api.get('/hostel/applications', { params: { hostelId } })).data.data,
  createApplication: async (payload: {
    preferredHostelId?: string;
    preferredRoomType?: 'SINGLE' | 'DOUBLE' | 'TRIPLE';
    notes?: string;
  }) => (await api.post('/hostel/applications', payload)).data.data,
  reviewApplication: async (
    id: string,
    payload: {
      status: 'APPROVED' | 'REJECTED';
      roomId?: string;
      bedId?: string;
      reviewReason?: string;
    },
  ) => (await api.patch(`/hostel/applications/${id}`, payload)).data.data,
  listRoomChanges: async () => (await api.get('/hostel/room-changes')).data.data,
  requestRoomChange: async (payload: { requestedRoomId?: string; reason: string }) =>
    (await api.post('/hostel/room-changes', payload)).data.data,
  reviewRoomChange: async (id: string, status: 'APPROVED' | 'REJECTED', reviewReason?: string) =>
    (await api.patch(`/hostel/room-changes/${id}`, { status, reviewReason })).data.data,
  createAnnouncement: async (payload: { hostelId: string; title: string; content: string }) =>
    (await api.post('/hostel/announcements', payload)).data.data,
  getDashboard: async (): Promise<WardenDashboardData> =>
    (await api.get('/hostel/dashboard')).data.data,
};
