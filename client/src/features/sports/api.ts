import { api, type ApiResponse } from '../../lib/api';

export type SportFacilityType =
  | 'BADMINTON'
  | 'BASKETBALL'
  | 'CRICKET'
  | 'FOOTBALL'
  | 'TABLE_TENNIS'
  | 'SWIMMING'
  | 'INDOOR_GAMES'
  | 'OTHER';

export interface SportsFacilityBlock {
  id: string;
  startDate: string;
  endDate: string;
  reason: string | null;
}

export interface SportsFacility {
  id: string;
  name: string;
  sportType: SportFacilityType;
  description: string | null;
  location: string | null;
  rules: string | null;
  photoUrl: string | null;
  openTime: string;
  closeTime: string;
  slotDurationMinutes: number;
  capacityPerSlot: number;
  isActive: boolean;
  maintenanceBlocks?: SportsFacilityBlock[];
}

export interface AvailabilitySlot {
  startTime: string;
  endTime: string;
  label: string;
  bookedCount: number;
  capacity: number;
  availableSpots: number;
  status: 'AVAILABLE' | 'FULL' | 'BLOCKED' | 'PAST';
}

export interface FacilityAvailability {
  facility: SportsFacility;
  date: string;
  blockedReason: string | null;
  slots: AvailabilitySlot[];
}

export interface SportsBooking {
  id: string;
  facilityId: string;
  startTime: string;
  endTime: string;
  bookingDate: string;
  status: 'BOOKED' | 'CHECKED_IN' | 'CANCELLED' | 'NO_SHOW' | 'COMPLETED';
  isGroup: boolean;
  partySize: number;
  notes: string | null;
  facility: { id: string; name: string; sportType: SportFacilityType; location: string | null };
  user?: { id: string; name: string; email: string; rollNumber?: string | null };
  members?: Array<{ id: string; user: { id: string; name: string; email: string } }>;
}

export interface SportsRestriction {
  id: string;
  reason: string;
  noShowCount: number;
  endsAt: string;
  user?: { id: string; name: string; email: string; rollNumber?: string | null };
}

export interface SportsEquipment {
  id: string;
  name: string;
  category: string;
  description: string | null;
  totalQuantity: number;
  availableQuantity: number;
  condition: 'GOOD' | 'FAIR' | 'DAMAGED' | 'MAINTENANCE';
  defaultLoanHours: number;
  isActive: boolean;
}

export interface EquipmentLoan {
  id: string;
  equipmentId: string;
  quantity: number;
  status: 'RESERVED' | 'ISSUED' | 'RETURNED' | 'CANCELLED' | 'OVERDUE';
  requestedAt: string;
  dueAt: string;
  issuedAt: string | null;
  returnedAt: string | null;
  equipment: { id: string; name: string; category: string };
  user?: { id: string; name: string; email: string; rollNumber?: string | null };
}

export interface SearchUser {
  id: string;
  name: string;
  email: string;
  rollNumber: string | null;
  role: string;
}

export async function fetchFacilities(sportType?: string) {
  const { data } = await api.get<ApiResponse<SportsFacility[]>>('/sports/facilities', {
    params: sportType ? { sportType } : undefined,
  });
  return data.data;
}

export async function createFacility(payload: FormData) {
  const { data } = await api.post<ApiResponse<SportsFacility>>('/sports/facilities', payload);
  return data.data;
}

export async function addFacilityBlock(
  facilityId: string,
  payload: { startDate: string; endDate: string; reason?: string },
) {
  const { data } = await api.post<ApiResponse<SportsFacilityBlock>>(
    `/sports/facilities/${facilityId}/blocks`,
    payload,
  );
  return data.data;
}

export async function fetchAvailability(facilityId: string, date: string) {
  const { data } = await api.get<ApiResponse<FacilityAvailability>>(
    `/sports/facilities/${facilityId}/availability`,
    { params: { date } },
  );
  return data.data;
}

export async function bookSlot(payload: {
  facilityId: string;
  startTime: string;
  endTime: string;
  isGroup?: boolean;
  memberIds?: string[];
  notes?: string;
}) {
  const { data } = await api.post<ApiResponse<SportsBooking>>('/sports/bookings', payload);
  return data.data;
}

export async function fetchMyBookings() {
  const { data } = await api.get<
    ApiResponse<{
      bookings: SportsBooking[];
      activeRestriction: SportsRestriction | null;
      limits: {
        maxPerDay: number;
        maxPerWeek: number;
        cancelCutoffHours: number;
        noShowThreshold: number;
        restrictionDays: number;
      };
    }>
  >('/sports/bookings/my');
  return data.data;
}

export async function fetchBookingQr(bookingId: string) {
  const { data } = await api.get<
    ApiResponse<{ bookingId: string; token: string; qrDataUrl: string }>
  >(`/sports/bookings/${bookingId}/qr`);
  return data.data;
}

export async function cancelSportsBooking(bookingId: string) {
  const { data } = await api.post<ApiResponse<SportsBooking>>(
    `/sports/bookings/${bookingId}/cancel`,
  );
  return data.data;
}

export async function fetchStaffBookings(date: string, facilityId?: string) {
  const { data } = await api.get<ApiResponse<SportsBooking[]>>('/sports/staff/bookings', {
    params: { date, ...(facilityId ? { facilityId } : {}) },
  });
  return data.data;
}

export async function checkInBooking(bookingId: string) {
  const { data } = await api.post<ApiResponse<SportsBooking>>(
    `/sports/bookings/${bookingId}/check-in`,
  );
  return data.data;
}

export async function checkInByQr(token: string) {
  const { data } = await api.post<ApiResponse<SportsBooking>>('/sports/bookings/qr-check-in', {
    token,
  });
  return data.data;
}

export async function markNoShow(bookingId: string) {
  const { data } = await api.post(`/sports/bookings/${bookingId}/no-show`);
  return data.data;
}

export async function searchUsers(q: string) {
  const { data } = await api.get<ApiResponse<SearchUser[]>>('/sports/users/search', {
    params: { q },
  });
  return data.data;
}

export async function fetchEquipment() {
  const { data } = await api.get<ApiResponse<SportsEquipment[]>>('/sports/equipment');
  return data.data;
}

export async function createEquipment(payload: {
  name: string;
  category: string;
  description?: string;
  totalQuantity: number;
  defaultLoanHours?: number;
}) {
  const { data } = await api.post<ApiResponse<SportsEquipment>>('/sports/equipment', payload);
  return data.data;
}

export async function reserveEquipment(payload: {
  equipmentId: string;
  quantity: number;
  notes?: string;
}) {
  const { data } = await api.post<ApiResponse<EquipmentLoan>>('/sports/loans', payload);
  return data.data;
}

export async function fetchMyLoans() {
  const { data } = await api.get<ApiResponse<EquipmentLoan[]>>('/sports/loans/my');
  return data.data;
}

export async function fetchAllLoans(overdueOnly = false) {
  const { data } = await api.get<ApiResponse<EquipmentLoan[]>>('/sports/loans', {
    params: overdueOnly ? { overdueOnly: true } : undefined,
  });
  return data.data;
}

export async function issueLoan(loanId: string) {
  const { data } = await api.post<ApiResponse<EquipmentLoan>>(`/sports/loans/${loanId}/issue`);
  return data.data;
}

export async function returnLoan(loanId: string) {
  const { data } = await api.post<ApiResponse<EquipmentLoan>>(`/sports/loans/${loanId}/return`);
  return data.data;
}

export async function flagOverdueLoans() {
  const { data } = await api.post<ApiResponse<{ flaggedCount: number }>>(
    '/sports/loans/flag-overdue',
  );
  return data.data;
}
