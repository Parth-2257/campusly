import { api, downloadProtectedFile, type ApiResponse } from '../../lib/api';

export type EventStatus = 'PUBLISHED' | 'CANCELLED';
export type EventRegistrationStatus = 'REGISTERED' | 'WAITLISTED' | 'CANCELLED';

export interface EventsMeta {
  categories: string[];
  clubs: Array<{ id: string; name: string; category: string }>;
  ledClubs: Array<{ id: string; name: string }>;
  canCreate: boolean;
}

export interface EventItem {
  id: string;
  title: string;
  description: string;
  category: string;
  venue: string;
  startTime: string;
  endTime: string;
  capacity: number;
  status: EventStatus;
  hasBanner: boolean;
  bannerUrl: string | null;
  club: { id: string; name: string; category?: string } | null;
  organizer: { id: string; name: string; role: string };
  registeredCount: number;
  waitlistedCount: number;
  seatsRemaining: number;
  myRegistration: {
    id: string;
    status: EventRegistrationStatus;
    waitlistPosition: number | null;
    checkedInAt: string | null;
  } | null;
  canManage: boolean;
  createdAt: string;
}

export interface EventsDashboardResponse {
  upcomingEvents: Array<{
    id: string;
    title: string;
    category: string;
    venue: string;
    startTime: string;
    endTime: string;
    capacity: number;
    registeredCount: number;
    club: { id: string; name: string } | null;
    myRegistration: {
      status: EventRegistrationStatus;
      waitlistPosition: number | null;
    } | null;
  }>;
  myRegistrations: Array<{
    id: string;
    status: EventRegistrationStatus;
    waitlistPosition: number | null;
    registeredAt: string;
    event: {
      id: string;
      title: string;
      venue: string;
      startTime: string;
      endTime: string;
      category: string;
      club: { id: string; name: string } | null;
    };
  }>;
}

export interface EventAttendee {
  id: string;
  status: EventRegistrationStatus;
  waitlistPosition: number | null;
  checkedInAt: string | null;
  registeredAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    rollNumber: string | null;
    semester: number | null;
    section: string | null;
    department: { id: string; code: string; name: string } | null;
  };
  checkedInBy: { id: string; name: string } | null;
}

export async function fetchEventsMeta(): Promise<EventsMeta> {
  const { data } = await api.get<ApiResponse<EventsMeta>>('/events/meta');
  return data.data;
}

export async function fetchEventsDashboard(): Promise<EventsDashboardResponse> {
  const { data } = await api.get<ApiResponse<EventsDashboardResponse>>('/events/dashboard');
  return data.data;
}

export async function fetchEvents(params: {
  search?: string;
  category?: string;
  clubId?: string;
  dateFrom?: string;
  dateTo?: string;
  status?: EventStatus;
  page?: number;
  limit?: number;
}): Promise<{
  items: EventItem[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}> {
  const { data } = await api.get<
    ApiResponse<{
      items: EventItem[];
      pagination: { page: number; limit: number; total: number; totalPages: number };
    }>
  >('/events', { params });
  return data.data;
}

export async function createEvent(payload: {
  title: string;
  description: string;
  category: string;
  venue: string;
  startTime: string;
  endTime: string;
  capacity: number;
  clubId?: string | null;
  banner?: File | null;
}): Promise<EventItem> {
  const form = new FormData();
  form.append('title', payload.title);
  form.append('description', payload.description);
  form.append('category', payload.category);
  form.append('venue', payload.venue);
  form.append('startTime', payload.startTime);
  form.append('endTime', payload.endTime);
  form.append('capacity', String(payload.capacity));
  if (payload.clubId) form.append('clubId', payload.clubId);
  if (payload.banner) form.append('banner', payload.banner);
  const { data } = await api.post<ApiResponse<EventItem>>('/events', form);
  return data.data;
}

export async function updateEvent(
  id: string,
  payload: {
    title?: string;
    description?: string;
    category?: string;
    venue?: string;
    startTime?: string;
    endTime?: string;
    capacity?: number;
    clubId?: string | null;
    banner?: File | null;
  },
): Promise<EventItem> {
  const form = new FormData();
  if (payload.title !== undefined) form.append('title', payload.title);
  if (payload.description !== undefined) form.append('description', payload.description);
  if (payload.category !== undefined) form.append('category', payload.category);
  if (payload.venue !== undefined) form.append('venue', payload.venue);
  if (payload.startTime !== undefined) form.append('startTime', payload.startTime);
  if (payload.endTime !== undefined) form.append('endTime', payload.endTime);
  if (payload.capacity !== undefined) form.append('capacity', String(payload.capacity));
  if (payload.clubId !== undefined) form.append('clubId', payload.clubId ?? '');
  if (payload.banner) form.append('banner', payload.banner);
  const { data } = await api.patch<ApiResponse<EventItem>>(`/events/${id}`, form);
  return data.data;
}

export async function cancelEvent(id: string): Promise<void> {
  await api.post(`/events/${id}/cancel`);
}

export async function registerForEvent(
  id: string,
): Promise<{ status: EventRegistrationStatus; waitlistPosition: number | null }> {
  const { data } = await api.post<
    ApiResponse<{ status: EventRegistrationStatus; waitlistPosition: number | null }>
  >(`/events/${id}/register`);
  return data.data;
}

export async function cancelEventRegistration(id: string): Promise<void> {
  await api.delete(`/events/${id}/register`);
}

export async function fetchEventAttendees(
  eventId: string,
  params?: { status?: EventRegistrationStatus; search?: string },
): Promise<{
  event: { id: string; title: string; capacity: number };
  attendees: EventAttendee[];
}> {
  const { data } = await api.get<
    ApiResponse<{
      event: { id: string; title: string; capacity: number };
      attendees: EventAttendee[];
    }>
  >(`/events/${eventId}/attendees`, { params });
  return data.data;
}

export async function exportEventAttendeesCsv(eventId: string): Promise<void> {
  await downloadProtectedFile(
    `/events/${eventId}/attendees/export`,
    `event-${eventId}-attendees.csv`,
  );
}

export async function checkInEventAttendee(
  eventId: string,
  registrationId: string,
  checkedIn: boolean,
): Promise<void> {
  await api.post(`/events/${eventId}/attendees/${registrationId}/check-in`, { checkedIn });
}
