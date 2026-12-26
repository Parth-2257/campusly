import { api, type ApiResponse } from '../../lib/api';

export type CarpoolRideStatus = 'OPEN' | 'FULL' | 'COMPLETED' | 'CANCELLED';
export type CarpoolRequestStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'CANCELLED';
export type CarpoolVehicleType = 'CAR' | 'BIKE' | 'SCOOTER' | 'AUTO' | 'VAN' | 'OTHER';
export type CarpoolReportStatus = 'OPEN' | 'REVIEWED' | 'DISMISSED';

export interface CarpoolUserSummary {
  id: string;
  name: string;
  email?: string;
  phone?: string | null;
  avatarUrl?: string | null;
  role: string;
  department?: { id: string; code: string; name: string } | null;
  ratingAverage?: number | null;
  ratingCount?: number;
}

export interface CarpoolRequestItem {
  id: string;
  rideId: string;
  riderId: string;
  seatsRequested: number;
  message?: string | null;
  status: CarpoolRequestStatus;
  conversationId?: string | null;
  createdAt: string;
  rider?: CarpoolUserSummary;
  ride?: CarpoolRide;
}

export interface CarpoolRatingItem {
  id: string;
  rideId: string;
  raterId: string;
  rateeId: string;
  rating: number;
  review?: string | null;
  createdAt: string;
}

export interface CarpoolRide {
  id: string;
  driverId: string;
  fromLocation: string;
  toLocation: string;
  departureTime: string;
  totalSeats: number;
  availableSeats: number;
  costPerSeat: number;
  isFree: boolean;
  vehicleType: CarpoolVehicleType;
  notes?: string | null;
  womenOnly: boolean;
  isRecurring: boolean;
  recurringDays: string[];
  recurringUntil?: string | null;
  status: CarpoolRideStatus;
  createdAt: string;
  driver: CarpoolUserSummary;
  myRequest?: CarpoolRequestItem | null;
  requests?: CarpoolRequestItem[];
  ratings?: CarpoolRatingItem[];
  ratingsGivenByMe?: CarpoolRatingItem[];
}

export interface CarpoolMeta {
  popularPlaces: string[];
  vehicleTypes: CarpoolVehicleType[];
  rideStatuses: CarpoolRideStatus[];
  requestStatuses: CarpoolRequestStatus[];
  cancelCutoffHours: number;
  weekdays: string[];
}

export interface CarpoolReportItem {
  id: string;
  reason: string;
  status: CarpoolReportStatus;
  resolutionNote?: string | null;
  createdAt: string;
  reporter: CarpoolUserSummary;
  reportedUser: CarpoolUserSummary;
  ride?: { id: string; fromLocation: string; toLocation: string; departureTime: string } | null;
}

export interface CarpoolBlockItem {
  id: string;
  blockedId: string;
  reason?: string | null;
  createdAt: string;
  blocked: CarpoolUserSummary;
}

export interface MyRidesResponse {
  offered: CarpoolRide[];
  requested: CarpoolRequestItem[];
  history: {
    offered: CarpoolRide[];
    requested: CarpoolRequestItem[];
  };
}

export async function fetchCarpoolMeta(): Promise<CarpoolMeta> {
  const { data } = await api.get<ApiResponse<CarpoolMeta>>('/carpool/meta');
  return data.data;
}

export async function fetchCarpoolRides(params: {
  from?: string;
  to?: string;
  date?: string;
  timeFrom?: string;
  timeTo?: string;
  maxPrice?: number;
  isFree?: boolean;
  womenOnly?: boolean;
  includePast?: boolean;
}): Promise<{
  items: CarpoolRide[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}> {
  const { data } = await api.get<
    ApiResponse<{
      items: CarpoolRide[];
      pagination: { page: number; limit: number; total: number; totalPages: number };
    }>
  >('/carpool', { params });
  return data.data;
}

export async function fetchCarpoolRide(id: string): Promise<CarpoolRide> {
  const { data } = await api.get<ApiResponse<CarpoolRide>>(`/carpool/${id}`);
  return data.data;
}

export async function fetchMyRides(): Promise<MyRidesResponse> {
  const { data } = await api.get<ApiResponse<MyRidesResponse>>('/carpool/my-rides');
  return data.data;
}

export async function createCarpoolRide(payload: {
  fromLocation: string;
  toLocation: string;
  departureTime: string;
  totalSeats: number;
  isFree: boolean;
  costPerSeat: number;
  vehicleType: CarpoolVehicleType;
  notes?: string;
  womenOnly: boolean;
  isRecurring: boolean;
  recurringDays: string[];
  recurringUntil?: string | null;
}): Promise<CarpoolRide> {
  const { data } = await api.post<ApiResponse<CarpoolRide>>('/carpool', payload);
  return data.data;
}

export async function updateCarpoolRide(
  id: string,
  payload: Partial<{
    notes: string;
    costPerSeat: number;
    isFree: boolean;
    status: 'COMPLETED' | 'CANCELLED';
  }>,
): Promise<CarpoolRide> {
  const { data } = await api.patch<ApiResponse<CarpoolRide>>(`/carpool/${id}`, payload);
  return data.data;
}

export async function requestCarpoolSeats(
  rideId: string,
  seatsRequested: number,
  message?: string,
): Promise<CarpoolRequestItem> {
  const { data } = await api.post<ApiResponse<CarpoolRequestItem>>(`/carpool/${rideId}/requests`, {
    seatsRequested,
    message,
  });
  return data.data;
}

export async function updateCarpoolRequestStatus(
  rideId: string,
  requestId: string,
  status: 'ACCEPTED' | 'REJECTED' | 'CANCELLED',
): Promise<CarpoolRequestItem> {
  const { data } = await api.patch<ApiResponse<CarpoolRequestItem>>(
    `/carpool/${rideId}/requests/${requestId}`,
    { status },
  );
  return data.data;
}

export async function rateCarpoolParticipant(
  rideId: string,
  rateeId: string,
  rating: number,
  review?: string,
): Promise<void> {
  await api.post(`/carpool/${rideId}/ratings`, { rateeId, rating, review });
}

export async function reportCarpoolUser(payload: {
  rideId?: string;
  reportedUserId: string;
  reason: string;
}): Promise<void> {
  await api.post('/carpool/reports', payload);
}

export async function fetchCarpoolReports(): Promise<CarpoolReportItem[]> {
  const { data } = await api.get<ApiResponse<CarpoolReportItem[]>>('/carpool/reports');
  return data.data;
}

export async function resolveCarpoolReport(
  reportId: string,
  status: 'REVIEWED' | 'DISMISSED',
  resolutionNote?: string,
): Promise<void> {
  await api.patch(`/carpool/reports/${reportId}`, { status, resolutionNote });
}

export async function fetchCarpoolBlocks(): Promise<CarpoolBlockItem[]> {
  const { data } = await api.get<ApiResponse<CarpoolBlockItem[]>>('/carpool/blocks');
  return data.data;
}

export async function blockCarpoolUser(userId: string, reason?: string): Promise<void> {
  await api.post('/carpool/blocks', { userId, reason });
}

export async function unblockCarpoolUser(userId: string): Promise<void> {
  await api.delete(`/carpool/blocks/${userId}`);
}
