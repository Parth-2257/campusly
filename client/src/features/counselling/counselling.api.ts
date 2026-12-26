import { api, type ApiResponse } from '../../lib/api';

export type CounsellingTopic = 'STRESS' | 'ACADEMICS' | 'CAREER' | 'PERSONAL' | 'OTHER';
export type CounsellingMode = 'IN_PERSON' | 'ONLINE';
export type CounsellingBookingStatus = 'BOOKED' | 'COMPLETED' | 'CANCELLED';
export type DayOfWeek =
  'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY' | 'SUNDAY';

export interface CounsellingAvailability {
  id: string;
  dayOfWeek: DayOfWeek;
  startTime: string;
  endTime: string;
  slotDurationMinutes: number;
  defaultMode: CounsellingMode;
  defaultRoom: string | null;
  defaultMeetingLink: string | null;
  isActive?: boolean;
}

export interface CounsellorInfo {
  id: string;
  name: string;
  email: string;
  designation: string | null;
  bio: string | null;
  counsellingAvailabilities: CounsellingAvailability[];
}

export interface AvailableSlot {
  counsellorId: string;
  counsellorName: string;
  counsellorDesignation: string | null;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  defaultMode: CounsellingMode;
  defaultRoom: string | null;
  defaultMeetingLink: string | null;
}

export interface StudentBooking {
  id: string;
  startTime: string;
  endTime: string;
  topic: CounsellingTopic;
  mode: CounsellingMode;
  room: string | null;
  meetingLink: string | null;
  studentNote: string | null;
  status: CounsellingBookingStatus;
  cancelledAt: string | null;
  counsellor: { id: string; name: string; designation: string | null };
}

export interface CounsellorSession {
  id: string;
  startTime: string;
  endTime: string;
  topic: CounsellingTopic;
  mode: CounsellingMode;
  room: string | null;
  meetingLink: string | null;
  studentNote: string | null;
  status: CounsellingBookingStatus;
  student: {
    id: string;
    name: string;
    email: string;
    semester: number | null;
    rollNumber: string | null;
  };
  sessionNote: {
    id: string;
    content: string;
    followUpRecommended: boolean;
    updatedAt: string;
  } | null;
}

export interface UrgentHelpline {
  label: string;
  phone: string;
  availability: string;
}

export interface CounsellingResource {
  id: string;
  title: string;
  summary: string;
  content: string;
  category: string;
  resourceType: 'ARTICLE' | 'HELPLINE';
  phone: string | null;
  url: string | null;
  isPublished: boolean;
  isUrgent: boolean;
  sortOrder: number;
}

export interface WellbeingCheckIn {
  id: string;
  moodScore: number;
  moodLabel: string;
  energyScore: number | null;
  reflection: string | null;
  weekStart: string;
  updatedAt: string;
}

export interface CounsellingStats {
  totalBookings: number;
  activeCounsellors: number;
  totalResources: number;
  byStatus: Record<CounsellingBookingStatus, number>;
  byTopic: Record<CounsellingTopic, number>;
  byMode: Record<CounsellingMode, number>;
}

export async function fetchCounsellors(): Promise<CounsellorInfo[]> {
  const { data } = await api.get<ApiResponse<CounsellorInfo[]>>('/counselling/counsellors');
  return data.data;
}

export async function fetchSlots(counsellorId?: string, days = 14): Promise<AvailableSlot[]> {
  const { data } = await api.get<ApiResponse<AvailableSlot[]>>('/counselling/slots', {
    params: { ...(counsellorId ? { counsellorId } : {}), days },
  });
  return data.data;
}

export async function bookCounsellingSlot(payload: {
  counsellorId: string;
  startTime: string;
  endTime: string;
  topic: CounsellingTopic;
  mode: CounsellingMode;
  studentNote?: string;
}) {
  const { data } = await api.post<ApiResponse<StudentBooking>>('/counselling/bookings', payload);
  return data.data;
}

export async function fetchMyStudentBookings(): Promise<{
  upcoming: StudentBooking[];
  past: StudentBooking[];
  cutoffHours: number;
}> {
  const { data } = await api.get<
    ApiResponse<{ upcoming: StudentBooking[]; past: StudentBooking[]; cutoffHours: number }>
  >('/counselling/bookings/mine');
  return data.data;
}

export async function cancelCounsellingBooking(id: string) {
  const { data } = await api.post<ApiResponse<{ id: string }>>(
    `/counselling/bookings/${id}/cancel`,
  );
  return data.data;
}

export async function rescheduleCounsellingBooking(
  id: string,
  payload: { startTime: string; endTime: string; mode?: CounsellingMode },
) {
  const { data } = await api.patch<ApiResponse<{ id: string }>>(
    `/counselling/bookings/${id}/reschedule`,
    payload,
  );
  return data.data;
}

export async function fetchCounsellorDashboard(): Promise<{
  today: CounsellorSession[];
  upcoming: CounsellorSession[];
  past: CounsellorSession[];
}> {
  const { data } = await api.get<
    ApiResponse<{
      today: CounsellorSession[];
      upcoming: CounsellorSession[];
      past: CounsellorSession[];
    }>
  >('/counselling/dashboard');
  return data.data;
}

export async function updateBookingDetails(
  id: string,
  payload: { room?: string | null; meetingLink?: string | null; status?: 'COMPLETED' },
) {
  const { data } = await api.patch<ApiResponse<{ id: string }>>(
    `/counselling/bookings/${id}`,
    payload,
  );
  return data.data;
}

export async function saveSessionNote(
  bookingId: string,
  payload: { content: string; followUpRecommended: boolean },
) {
  const { data } = await api.put<ApiResponse<{ id: string }>>(
    `/counselling/bookings/${bookingId}/note`,
    payload,
  );
  return data.data;
}

export async function fetchMyAvailability(): Promise<CounsellingAvailability[]> {
  const { data } = await api.get<ApiResponse<CounsellingAvailability[]>>(
    '/counselling/availability',
  );
  return data.data;
}

export async function createAvailability(payload: {
  dayOfWeek: DayOfWeek;
  startTime: string;
  endTime: string;
  slotDurationMinutes: number;
  defaultMode: CounsellingMode;
  defaultRoom?: string;
  defaultMeetingLink?: string;
}) {
  const { data } = await api.post<ApiResponse<CounsellingAvailability>>(
    '/counselling/availability',
    payload,
  );
  return data.data;
}

export async function deleteAvailability(id: string) {
  const { data } = await api.delete<ApiResponse<{ id: string }>>(`/counselling/availability/${id}`);
  return data.data;
}

export async function fetchResources(): Promise<{
  urgentHelplines: UrgentHelpline[];
  resources: CounsellingResource[];
}> {
  const { data } =
    await api.get<
      ApiResponse<{ urgentHelplines: UrgentHelpline[]; resources: CounsellingResource[] }>
    >('/counselling/resources');
  return data.data;
}

export async function createResource(payload: {
  title: string;
  summary: string;
  content: string;
  category: string;
  resourceType: 'ARTICLE' | 'HELPLINE';
  phone?: string;
  url?: string;
  isUrgent?: boolean;
}) {
  const { data } = await api.post<ApiResponse<CounsellingResource>>(
    '/counselling/resources',
    payload,
  );
  return data.data;
}

export async function deleteResource(id: string) {
  const { data } = await api.delete<ApiResponse<{ id: string }>>(`/counselling/resources/${id}`);
  return data.data;
}

export async function fetchWellbeingHistory(): Promise<WellbeingCheckIn[]> {
  const { data } = await api.get<ApiResponse<WellbeingCheckIn[]>>('/counselling/wellbeing');
  return data.data;
}

export async function saveWellbeingCheckIn(payload: {
  moodScore: number;
  energyScore?: number;
  reflection?: string;
}) {
  const { data } = await api.put<ApiResponse<WellbeingCheckIn>>('/counselling/wellbeing', payload);
  return data.data;
}

export async function fetchCounsellingStats(): Promise<CounsellingStats> {
  const { data } = await api.get<ApiResponse<CounsellingStats>>('/counselling/stats');
  return data.data;
}
