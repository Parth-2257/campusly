import { api, type ApiResponse } from '../../lib/api';
import type { UserRole } from '../../context/AuthContext';

export type InterviewTopic = 'HR' | 'TECHNICAL' | 'APTITUDE' | 'GROUP_DISCUSSION';
export type InterviewSlotStatus = 'OPEN' | 'BOOKED' | 'CANCELLED';
export type InterviewBookingStatus = 'BOOKED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';

export interface InterviewDepartment {
  id: string;
  code: string;
  name: string;
}

export interface MentorAlumniSummary {
  id: string;
  company: string;
  jobRole: string;
  graduationYear: number;
  location: string;
  skills: string[];
  linkedinUrl: string | null;
  openToMentoring: boolean;
  isVerified: boolean;
}

export interface MentorSummary {
  id: string;
  name: string;
  role: UserRole;
  designation: string | null;
  avatarUrl: string | null;
  bio: string | null;
  department: InterviewDepartment | null;
  alumniProfile: MentorAlumniSummary | null;
}

export interface InterviewSlot {
  id: string;
  mentorId: string;
  startTime: string;
  endTime: string;
  topics: InterviewTopic[];
  title: string | null;
  notes: string | null;
  meetingLink: string | null;
  status: InterviewSlotStatus;
  mentor?: MentorSummary;
}

export interface MentorCard extends MentorSummary {
  upcomingOpenSlots: Array<{
    id: string;
    startTime: string;
    endTime: string;
    topics: InterviewTopic[];
    title: string | null;
  }>;
  openSlotsCount: number;
  availableTopics: InterviewTopic[];
  completedSessionsCount: number;
}

export interface StudentSummary {
  id: string;
  name: string;
  email: string;
  rollNumber: string | null;
  year: number | null;
  semester: number | null;
  section: string | null;
  avatarUrl: string | null;
  department: InterviewDepartment | null;
}

export interface InterviewFeedback {
  id: string;
  bookingId: string;
  mentorId: string;
  studentId: string;
  communication: number;
  technical: number;
  confidence: number;
  overallScore: number;
  strengths: string | null;
  improvements: string | null;
  comments: string;
  createdAt: string;
  mentor?: MentorSummary;
  booking?: {
    id: string;
    topic: InterviewTopic;
    slot: { startTime: string; endTime: string; title: string | null };
  };
}

export interface InterviewBooking {
  id: string;
  slotId: string;
  mentorId: string;
  studentId: string;
  topic: InterviewTopic;
  meetingLink: string | null;
  studentNotes: string | null;
  status: InterviewBookingStatus;
  cancelReason: string | null;
  cancelledAt: string | null;
  createdAt: string;
  slot: InterviewSlot;
  mentor?: MentorSummary;
  student?: StudentSummary;
  feedback: InterviewFeedback | null;
}

export interface InterviewsMeta {
  topics: InterviewTopic[];
  mentorRoles: UserRole[];
  cutoffHours: number;
  reminderMinutes: number;
  canMentor: boolean;
  isVerifiedAlumni: boolean;
  canBook: boolean;
  departments: InterviewDepartment[];
}

export interface MentorDashboardResponse {
  openSlots: InterviewSlot[];
  upcomingSessions: InterviewBooking[];
  pastSessions: InterviewBooking[];
  feedbackPending: InterviewBooking[];
  stats: {
    openSlotsCount: number;
    upcomingCount: number;
    completedCount: number;
    feedbackPendingCount: number;
  };
}

export interface FeedbackProgressResponse {
  items: InterviewFeedback[];
  timeline: Array<{
    index: number;
    id: string;
    date: string;
    topic: InterviewTopic;
    communication: number;
    technical: number;
    confidence: number;
    overallScore: number;
  }>;
  summary: {
    totalSessions: number;
    avgCommunication: number;
    avgTechnical: number;
    avgConfidence: number;
    avgOverall: number;
    latestScore: number | null;
    scoreDelta: number | null;
  };
}

export async function fetchInterviewsMeta(): Promise<InterviewsMeta> {
  const { data } = await api.get<ApiResponse<InterviewsMeta>>('/interviews/meta');
  return data.data;
}

export async function fetchMentors(params: {
  search?: string;
  role?: string;
  topic?: string;
  departmentId?: string;
  page?: number;
  limit?: number;
}): Promise<{
  items: MentorCard[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}> {
  const { data } = await api.get<
    ApiResponse<{
      items: MentorCard[];
      pagination: { page: number; limit: number; total: number; totalPages: number };
    }>
  >('/interviews/mentors', { params });
  return data.data;
}

export async function fetchInterviewSlots(params: {
  mentorId?: string;
  topic?: string;
  status?: InterviewSlotStatus;
  onlyUpcoming?: boolean;
  page?: number;
  limit?: number;
}): Promise<{
  items: InterviewSlot[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}> {
  const { data } = await api.get<
    ApiResponse<{
      items: InterviewSlot[];
      pagination: { page: number; limit: number; total: number; totalPages: number };
    }>
  >('/interviews/slots', { params });
  return data.data;
}

export async function createInterviewSlot(payload: {
  startTime: string;
  endTime: string;
  topics: InterviewTopic[];
  title?: string | null;
  notes?: string | null;
  meetingLink?: string | null;
}): Promise<InterviewSlot> {
  const { data } = await api.post<ApiResponse<InterviewSlot>>('/interviews/slots', payload);
  return data.data;
}

export async function deleteInterviewSlot(slotId: string): Promise<void> {
  await api.delete(`/interviews/slots/${slotId}`);
}

export async function bookInterviewSlot(payload: {
  slotId: string;
  topic: InterviewTopic;
  studentNotes?: string | null;
}): Promise<InterviewBooking> {
  const { data } = await api.post<ApiResponse<InterviewBooking>>('/interviews/bookings', payload);
  return data.data;
}

export async function fetchMyBookings(): Promise<InterviewBooking[]> {
  const { data } = await api.get<ApiResponse<InterviewBooking[]>>('/interviews/bookings/me');
  return data.data;
}

export async function fetchMentorDashboard(): Promise<MentorDashboardResponse> {
  const { data } = await api.get<ApiResponse<MentorDashboardResponse>>(
    '/interviews/mentor/dashboard',
  );
  return data.data;
}

export async function cancelInterviewBooking(
  bookingId: string,
  reason?: string | null,
): Promise<InterviewBooking> {
  const { data } = await api.patch<ApiResponse<InterviewBooking>>(
    `/interviews/bookings/${bookingId}/cancel`,
    { reason: reason ?? null },
  );
  return data.data;
}

export async function rescheduleInterviewBooking(
  bookingId: string,
  payload: { newSlotId: string; topic?: InterviewTopic; studentNotes?: string | null },
): Promise<InterviewBooking> {
  const { data } = await api.patch<ApiResponse<InterviewBooking>>(
    `/interviews/bookings/${bookingId}/reschedule`,
    payload,
  );
  return data.data;
}

export async function updateInterviewBooking(
  bookingId: string,
  payload: { meetingLink?: string | null; status?: 'BOOKED' | 'COMPLETED' | 'NO_SHOW' },
): Promise<InterviewBooking> {
  const { data } = await api.patch<ApiResponse<InterviewBooking>>(
    `/interviews/bookings/${bookingId}`,
    payload,
  );
  return data.data;
}

export async function submitInterviewFeedback(
  bookingId: string,
  payload: {
    communication: number;
    technical: number;
    confidence: number;
    strengths?: string | null;
    improvements?: string | null;
    comments: string;
  },
): Promise<InterviewFeedback> {
  const { data } = await api.post<ApiResponse<InterviewFeedback>>(
    `/interviews/bookings/${bookingId}/feedback`,
    payload,
  );
  return data.data;
}

export async function fetchMyFeedbackProgress(): Promise<FeedbackProgressResponse> {
  const { data } = await api.get<ApiResponse<FeedbackProgressResponse>>('/interviews/feedback/me');
  return data.data;
}

export async function sendInterviewReminders(): Promise<{ remindedCount: number }> {
  const { data } = await api.post<ApiResponse<{ remindedCount: number }>>(
    '/interviews/reminders/send',
  );
  return data.data;
}
