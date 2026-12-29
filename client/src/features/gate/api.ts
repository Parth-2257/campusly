import { api } from '../../lib/api';

export interface VehicleRegistration {
  id: string;
  ownerId: string;
  vehicleType: 'CAR' | 'MOTORCYCLE' | 'SCOOTER' | 'BICYCLE' | 'EV' | 'OTHER';
  numberPlate: string;
  makeModel?: string | null;
  color?: string | null;
  documentName?: string | null;
  stickerNumber?: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'REVOKED';
  createdAt: string;
  owner: { id: string; name: string; email: string; role: string; phone?: string | null };
}

export interface ParkingLot {
  id: string;
  code: string;
  name: string;
  capacity: number;
  occupied: number;
  available: number;
  locationDesc?: string | null;
}

export interface GateLogRecord {
  id: string;
  gateName: string;
  entityType: 'PERSON' | 'VEHICLE' | 'VISITOR' | 'OUTPASS';
  direction: 'ENTRY' | 'EXIT';
  subjectName: string;
  identifier?: string | null;
  isUnregisteredVehicle: boolean;
  notes?: string | null;
  loggedAt: string;
  loggedBy: { id: string; name: string };
  parkingLot?: { id: string; code: string; name: string } | null;
}

export interface CampusAlert {
  id: string;
  severity: 'LOCKDOWN' | 'EVACUATION' | 'EMERGENCY_NOTICE';
  title: string;
  message: string;
  reason: string;
  isActive: boolean;
  createdAt: string;
  triggeredBy?: { id: string; name: string; role: string };
}

export const gateApi = {
  listVehicles: async () => {
    const { data } = await api.get<{ data: VehicleRegistration[] }>('/gate/vehicles');
    return data.data;
  },
  registerVehicle: async (formData: FormData) => {
    const { data } = await api.post<{ data: VehicleRegistration }>('/gate/vehicles', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data.data;
  },
  reviewVehicle: async (id: string, decision: 'APPROVE' | 'REJECT', rejectionReason?: string) => {
    const { data } = await api.patch(`/gate/vehicles/${id}/review`, { decision, rejectionReason });
    return data;
  },
  getVehicleQr: async (id: string) => {
    const { data } = await api.get<{
      data: {
        id: string;
        numberPlate: string;
        stickerNumber: string;
        token: string;
        qrDataUrl: string;
      };
    }>(`/gate/vehicles/${id}/qr`);
    return data.data;
  },
  lookupVehicle: async (plate: string) => {
    const { data } = await api.get<{
      data: { registered: boolean; numberPlate: string; vehicle: VehicleRegistration | null };
    }>('/gate/vehicles/lookup', { params: { plate } });
    return data.data;
  },
  logVehicleGate: async (payload: {
    numberPlate?: string;
    token?: string;
    direction: 'ENTRY' | 'EXIT';
    gateName?: string;
    parkingLotId?: string;
    notes?: string;
  }) => {
    const { data } = await api.post('/gate/vehicles/log', payload);
    return data;
  },
  listParkingLots: async () => {
    const { data } = await api.get<{ data: ParkingLot[] }>('/gate/parking');
    return data.data;
  },
  listLogs: async (params?: {
    entityType?: string;
    direction?: string;
    gateName?: string;
    date?: string;
    search?: string;
  }) => {
    const { data } = await api.get<{ data: GateLogRecord[] }>('/gate/logs', { params });
    return data.data;
  },
  getInsideCampus: async () => {
    const { data } = await api.get<{
      data: {
        visitorsInsideCount: number;
        vehiclesInsideCount: number;
        visitorsInside: Array<{
          id: string;
          visitorName: string;
          shortCode: string;
          entryTime: string;
        }>;
        vehiclesInside: GateLogRecord[];
      };
    }>('/gate/inside');
    return data.data;
  },
  getSummary: async () => {
    const { data } = await api.get<{
      data: {
        totalToday: number;
        entriesToday: number;
        exitsToday: number;
        unregisteredVehiclesToday: number;
        visitorsInsideCount: number;
        vehiclesInsideCount: number;
      };
    }>('/gate/summary');
    return data.data;
  },
  getActiveAlerts: async () => {
    const { data } = await api.get<{ data: CampusAlert[] }>('/gate/alerts/active');
    return data.data;
  },
  triggerAlert: async (payload: {
    severity: 'LOCKDOWN' | 'EVACUATION' | 'EMERGENCY_NOTICE';
    title: string;
    message: string;
    reason: string;
    confirm: true;
  }) => {
    const { data } = await api.post<{ data: CampusAlert }>('/gate/alerts', payload);
    return data.data;
  },
  resolveAlert: async (id: string) => {
    const { data } = await api.post(`/gate/alerts/${id}/resolve`);
    return data;
  },
};
