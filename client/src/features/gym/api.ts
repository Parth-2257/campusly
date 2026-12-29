import { api, type ApiResponse } from '../../lib/api';

export interface GymPlan {
  id: string;
  name: string;
  description: string | null;
  durationDays: number;
  pricePaise: number;
  features: string[];
  isActive: boolean;
}

export interface GymMembership {
  id: string;
  planId: string;
  status: 'PENDING' | 'ACTIVE' | 'EXPIRED' | 'REJECTED' | 'CANCELLED';
  startDate: string;
  endDate: string;
  rejectionReason: string | null;
  feeReferenceId: string | null;
  plan: GymPlan;
  user?: { id: string; name: string; email: string; rollNumber?: string | null };
}

export interface GymOccupancy {
  currentCount: number;
  maxCapacity: number;
  percent: number;
  level: 'QUIET' | 'MODERATE' | 'CROWDED';
  updatedAt: string;
}

export interface GymSlot {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  capacity: number;
  bookedCount: number;
  checkedInCount: number;
  availableSpots: number;
  isFull: boolean;
}

export interface GymSlotBooking {
  id: string;
  bookingDate: string;
  status: 'BOOKED' | 'CHECKED_IN' | 'CHECKED_OUT' | 'CANCELLED' | 'NO_SHOW';
  slotConfig: { id: string; name: string; startTime: string; endTime: string };
  user?: { id: string; name: string; email: string; rollNumber?: string | null };
}

export interface WorkoutPlan {
  id: string;
  title: string;
  description: string | null;
  level: string;
  exercises: Array<{ name: string; sets: number; reps: string; restSeconds?: number }>;
}

export interface WorkoutLog {
  id: string;
  workoutDate: string;
  exercise: string;
  sets: number;
  reps: number;
  weightKg: number | null;
  durationMinutes: number | null;
  notes: string | null;
}

export interface WorkoutProgressPoint {
  date: string;
  totalVolume: number;
  sessions: number;
  maxWeight: number;
}

export async function fetchGymPlans() {
  const { data } = await api.get<ApiResponse<GymPlan[]>>('/gym/plans');
  return data.data;
}

export async function fetchMyMembership() {
  const { data } =
    await api.get<ApiResponse<{ active: GymMembership | null; history: GymMembership[] }>>(
      '/gym/memberships/me',
    );
  return data.data;
}

export async function requestMembership(payload: { planId: string; startDate: string }) {
  const { data } = await api.post<ApiResponse<GymMembership>>('/gym/memberships', payload);
  return data.data;
}

export async function fetchAllMemberships() {
  const { data } = await api.get<ApiResponse<GymMembership[]>>('/gym/memberships');
  return data.data;
}

export async function reviewMembership(id: string, status: 'ACTIVE' | 'REJECTED') {
  const { data } = await api.patch<ApiResponse<GymMembership>>(`/gym/memberships/${id}/review`, {
    status,
  });
  return data.data;
}

export async function fetchGymSlots(date: string) {
  const { data } = await api.get<
    ApiResponse<{ date: string; occupancy: GymOccupancy; slots: GymSlot[] }>
  >('/gym/slots', { params: { date } });
  return data.data;
}

export async function bookGymSlot(slotConfigId: string, date: string) {
  const { data } = await api.post<ApiResponse<GymSlotBooking>>('/gym/bookings', {
    slotConfigId,
    date,
  });
  return data.data;
}

export async function fetchMyGymBookings() {
  const { data } = await api.get<ApiResponse<GymSlotBooking[]>>('/gym/bookings/my');
  return data.data;
}

export async function fetchStaffGymBookings(date: string) {
  const { data } = await api.get<ApiResponse<GymSlotBooking[]>>('/gym/staff/bookings', {
    params: { date },
  });
  return data.data;
}

export async function cancelGymBooking(id: string) {
  const { data } = await api.post(`/gym/bookings/${id}/cancel`);
  return data.data;
}

export async function checkInGymBooking(id: string) {
  const { data } = await api.post(`/gym/bookings/${id}/check-in`);
  return data.data;
}

export async function checkOutGymBooking(id: string) {
  const { data } = await api.post(`/gym/bookings/${id}/check-out`);
  return data.data;
}

export async function fetchWorkoutPlans() {
  const { data } = await api.get<ApiResponse<WorkoutPlan[]>>('/gym/workout-plans');
  return data.data;
}

export async function fetchMyWorkouts() {
  const { data } =
    await api.get<ApiResponse<{ logs: WorkoutLog[]; progress: WorkoutProgressPoint[] }>>(
      '/gym/workouts/my',
    );
  return data.data;
}

export async function logWorkout(payload: {
  exercise: string;
  sets: number;
  reps: number;
  weightKg?: number;
  durationMinutes?: number;
  notes?: string;
}) {
  const { data } = await api.post<ApiResponse<WorkoutLog>>('/gym/workouts', payload);
  return data.data;
}
