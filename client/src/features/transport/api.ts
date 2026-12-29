import { api } from '../../lib/api';

export interface BusStop {
  id: string;
  routeId: string;
  name: string;
  sequence: number;
  latitude: number;
  longitude: number;
  scheduledOffsetMin: number;
  landmark?: string | null;
}

export interface BusSchedule {
  id: string;
  routeId: string;
  busId?: string | null;
  dayOfWeek: string;
  shift: 'MORNING' | 'AFTERNOON' | 'EVENING' | 'NIGHT';
  departureTime: string;
  isHoliday: boolean;
  bus?: { id: string; label: string; numberPlate: string; capacity: number } | null;
}

export interface BusRoute {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  isActive: boolean;
  capacity: number;
  approvedPassCount: number;
  subscriberCount: number;
  isSubscribed: boolean;
  subscribedStopId?: string | null;
  stops: BusStop[];
  schedules: BusSchedule[];
  activeTrip?: {
    id: string;
    status: string;
    startedAt: string;
    delayMinutes: number;
    lastLatitude?: number | null;
    lastLongitude?: number | null;
    lastSpeedKmh?: number | null;
    etaMinutes?: number | null;
    nextStop?: { id: string; name: string; sequence: number } | null;
    bus?: { id: string; label: string; numberPlate: string; capacity: number };
  } | null;
}

export interface Bus {
  id: string;
  numberPlate: string;
  label: string;
  capacity: number;
  driverId?: string | null;
  condition: 'GOOD' | 'MAINTENANCE' | 'OUT_OF_SERVICE';
  notes?: string | null;
  driver?: { id: string; name: string; email: string } | null;
}

export interface BusPass {
  id: string;
  userId: string;
  routeId: string;
  stopId: string;
  period: 'MONTHLY' | 'SEMESTER' | 'ANNUAL';
  status: 'PENDING' | 'APPROVED' | 'WAITLISTED' | 'REJECTED' | 'EXPIRED' | 'CANCELLED';
  waitlistPosition?: number | null;
  validFrom?: string | null;
  validUntil?: string | null;
  feeReference?: string | null;
  createdAt: string;
  user?: { id: string; name: string; email: string; rollNumber?: string | null };
  route: { id: string; code: string; name: string };
  stop: { id: string; name: string; sequence: number };
}

export interface BusTrip {
  id: string;
  routeId: string;
  busId: string;
  status: 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  startedAt: string;
  endedAt?: string | null;
  lastLatitude?: number | null;
  lastLongitude?: number | null;
  etaMinutes?: number | null;
  delayMinutes: number;
  route: { id: string; code: string; name: string; stops: BusStop[] };
  bus: { id: string; label: string; numberPlate: string; capacity: number };
  nextStop?: { id: string; name: string; sequence: number } | null;
  _count?: { boardingLogs: number };
}

export interface BusIncident {
  id: string;
  category: 'LATE' | 'UNSAFE_DRIVING' | 'CLEANLINESS' | 'OTHER';
  title: string;
  description: string;
  status: 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED' | 'DISMISSED';
  resolutionNote?: string | null;
  createdAt: string;
  reporter: { id: string; name: string; role: string };
  trip?: { id: string; route: { code: string; name: string } } | null;
}

export interface TransportReportSummary {
  passCounts: Record<string, number>;
  totalTrips: number;
  onTimeTrips: number;
  onTimeRate: number;
  openIncidents: number;
  routes: Array<{
    id: string;
    code: string;
    name: string;
    subscribers: number;
    totalPasses: number;
    approvedPasses: number;
    waitlistedPasses: number;
    tripsCount: number;
    avgDelayMinutes: number;
  }>;
}

export const transportApi = {
  listRoutes: async (stop?: string) => {
    const { data } = await api.get<{ data: BusRoute[] }>('/transport/routes', {
      params: stop ? { stop } : undefined,
    });
    return data.data;
  },
  createRoute: async (payload: {
    code: string;
    name: string;
    description?: string;
    stops: Array<{
      name: string;
      sequence: number;
      latitude: number;
      longitude: number;
      scheduledOffsetMin: number;
    }>;
  }) => {
    const { data } = await api.post<{ data: BusRoute }>('/transport/routes', payload);
    return data.data;
  },
  subscribeRoute: async (routeId: string, stopId?: string) => {
    const { data } = await api.post(`/transport/routes/${routeId}/subscribe`, { stopId });
    return data;
  },
  unsubscribeRoute: async (routeId: string) => {
    const { data } = await api.delete(`/transport/routes/${routeId}/subscribe`);
    return data;
  },
  listBuses: async () => {
    const { data } = await api.get<{ data: Bus[] }>('/transport/buses');
    return data.data;
  },
  listDrivers: async () => {
    const { data } = await api.get<{ data: Array<{ id: string; name: string; email: string }> }>(
      '/transport/drivers',
    );
    return data.data;
  },
  createBus: async (payload: {
    numberPlate: string;
    label: string;
    capacity: number;
    driverId?: string | null;
    condition?: 'GOOD' | 'MAINTENANCE' | 'OUT_OF_SERVICE';
  }) => {
    const { data } = await api.post<{ data: Bus }>('/transport/buses', payload);
    return data.data;
  },
  createSchedule: async (payload: {
    routeId: string;
    busId?: string | null;
    dayOfWeek: string;
    shift: string;
    departureTime: string;
    isHoliday?: boolean;
  }) => {
    const { data } = await api.post('/transport/schedules', payload);
    return data;
  },
  listPasses: async () => {
    const { data } = await api.get<{ data: BusPass[] }>('/transport/passes');
    return data.data;
  },
  applyPass: async (payload: {
    routeId: string;
    stopId: string;
    period: 'MONTHLY' | 'SEMESTER' | 'ANNUAL';
    feeReference?: string;
  }) => {
    const { data } = await api.post<{ data: BusPass }>('/transport/passes', payload);
    return data.data;
  },
  reviewPass: async (id: string, decision: 'APPROVE' | 'REJECT', rejectionReason?: string) => {
    const { data } = await api.patch<{ data: BusPass }>(`/transport/passes/${id}/review`, {
      decision,
      rejectionReason,
    });
    return data.data;
  },
  cancelPass: async (id: string) => {
    const { data } = await api.post(`/transport/passes/${id}/cancel`);
    return data;
  },
  getPassQr: async (id: string) => {
    const { data } = await api.get<{
      data: {
        passId: string;
        token: string;
        qrDataUrl: string;
        validUntil: string;
        route: { code: string; name: string };
        stop: { name: string };
      };
    }>(`/transport/passes/${id}/qr`);
    return data.data;
  },
  listTrips: async () => {
    const { data } = await api.get<{ data: BusTrip[] }>('/transport/trips');
    return data.data;
  },
  startTrip: async (payload: { routeId: string; busId: string; delayMinutes?: number }) => {
    const { data } = await api.post<{ data: BusTrip }>('/transport/trips/start', payload);
    return data.data;
  },
  updateLocation: async (
    tripId: string,
    payload: { latitude: number; longitude: number; speedKmh?: number },
  ) => {
    const { data } = await api.post(`/transport/trips/${tripId}/location`, payload);
    return data;
  },
  endTrip: async (tripId: string) => {
    const { data } = await api.post(`/transport/trips/${tripId}/end`);
    return data;
  },
  boardPassenger: async (tripId: string, token: string) => {
    const { data } = await api.post<{
      data: {
        alreadyBoarded: boolean;
        passenger: { name: string; email: string; rollNumber?: string | null };
        stop: { name: string };
        boardedCount: number;
        capacity: number;
      };
    }>(`/transport/trips/${tripId}/board`, { token });
    return data.data;
  },
  sendAnnouncement: async (payload: {
    routeId?: string;
    category: 'DELAY' | 'ROUTE_CHANGE' | 'CANCELLATION';
    title: string;
    body: string;
  }) => {
    const { data } = await api.post('/transport/announcements', payload);
    return data;
  },
  listIncidents: async () => {
    const { data } = await api.get<{ data: BusIncident[] }>('/transport/incidents');
    return data.data;
  },
  createIncident: async (payload: {
    routeId?: string;
    tripId?: string;
    category: 'LATE' | 'UNSAFE_DRIVING' | 'CLEANLINESS' | 'OTHER';
    title: string;
    description: string;
  }) => {
    const { data } = await api.post<{ data: BusIncident }>('/transport/incidents', payload);
    return data.data;
  },
  reviewIncident: async (id: string, status: string, resolutionNote?: string) => {
    const { data } = await api.patch(`/transport/incidents/${id}`, { status, resolutionNote });
    return data;
  },
  getReportSummary: async () => {
    const { data } = await api.get<{ data: TransportReportSummary }>('/transport/reports/summary');
    return data.data;
  },
  exportReportCsv: async () => {
    const { data } = await api.get<Blob>('/transport/reports/export', { responseType: 'blob' });
    return data;
  },
};
