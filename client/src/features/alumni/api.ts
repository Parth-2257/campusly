import { api, type ApiResponse } from '../../lib/api';
import type { UserRole } from '../../context/AuthContext';

export type MentorshipRequestStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'CANCELLED';
export type AlumniPostType = 'REFERRAL' | 'CAREER_TIP';

export interface AlumniDepartment {
  id: string;
  code: string;
  name: string;
}

export interface AlumniProfileItem {
  id: string;
  userId: string;
  graduationYear: number;
  departmentId?: string | null;
  department: AlumniDepartment | null;
  company: string;
  jobRole: string;
  location: string;
  skills: string[];
  bio: string | null;
  linkedinUrl: string | null;
  openToMentoring: boolean;
  isVerified: boolean;
  openInterviewSlotsCount?: number;
  user: {
    id: string;
    name: string;
    email?: string;
    role: UserRole;
    avatarUrl: string | null;
    isActive?: boolean;
  };
  myMentorship?: {
    id: string;
    status: MentorshipRequestStatus;
    conversationId: string | null;
  } | null;
}

export interface AlumniMeta {
  departments: AlumniDepartment[];
  companies: string[];
  locations: string[];
  graduationYears: number[];
  myProfile: AlumniProfileItem | null;
  isAlumni: boolean;
  isVerifiedAlumni: boolean;
  isAdmin: boolean;
  isStudent: boolean;
}

export interface MentorshipRequestItem {
  id: string;
  studentId: string;
  alumniId: string;
  message: string;
  topics: string[];
  status: MentorshipRequestStatus;
  responseNote: string | null;
  conversationId: string | null;
  respondedAt: string | null;
  createdAt: string;
  student?: {
    id: string;
    name: string;
    email: string;
    rollNumber: string | null;
    year: number | null;
    semester: number | null;
    avatarUrl: string | null;
    department: AlumniDepartment | null;
  };
  alumni?: {
    id: string;
    name: string;
    avatarUrl: string | null;
    alumniProfile: {
      company: string;
      jobRole: string;
      graduationYear?: number;
      location?: string;
      linkedinUrl?: string | null;
    } | null;
  };
}

export interface AlumniPostItem {
  id: string;
  authorId: string;
  type: AlumniPostType;
  title: string;
  content: string;
  company: string | null;
  jobRole: string | null;
  location: string | null;
  applyUrl: string | null;
  tags: string[];
  createdAt: string;
  author?: {
    id: string;
    name: string;
    role: UserRole;
    avatarUrl: string | null;
    alumniProfile: {
      company: string;
      jobRole: string;
      graduationYear: number;
      isVerified: boolean;
    } | null;
  };
}

export interface AlumniDashboardResponse {
  myProfile: AlumniProfileItem | null;
  incomingRequests: MentorshipRequestItem[];
  activeMentees: MentorshipRequestItem[];
  pastRequests: MentorshipRequestItem[];
  myPosts: AlumniPostItem[];
  stats: {
    pendingCount: number;
    activeMenteesCount: number;
    postsCount: number;
  };
}

export async function fetchAlumniMeta(): Promise<AlumniMeta> {
  const { data } = await api.get<ApiResponse<AlumniMeta>>('/alumni/meta');
  return data.data;
}

export async function fetchAlumniDirectory(params: {
  search?: string;
  company?: string;
  departmentId?: string;
  graduationYear?: number;
  skill?: string;
  location?: string;
  openToMentoring?: string;
  page?: number;
  limit?: number;
}): Promise<{
  items: AlumniProfileItem[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}> {
  const { data } = await api.get<
    ApiResponse<{
      items: AlumniProfileItem[];
      pagination: { page: number; limit: number; total: number; totalPages: number };
    }>
  >('/alumni/directory', { params });
  return data.data;
}

export async function upsertMyAlumniProfile(payload: {
  graduationYear: number;
  departmentId?: string | null;
  company: string;
  jobRole: string;
  location: string;
  skills: string[];
  bio?: string | null;
  linkedinUrl?: string | null;
  openToMentoring: boolean;
}): Promise<AlumniProfileItem> {
  const { data } = await api.put<ApiResponse<AlumniProfileItem>>('/alumni/profile/me', payload);
  return data.data;
}

export async function fetchAdminAlumniProfiles(params: {
  verified?: string;
  search?: string;
  page?: number;
  limit?: number;
}): Promise<{
  items: AlumniProfileItem[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}> {
  const { data } = await api.get<
    ApiResponse<{
      items: AlumniProfileItem[];
      pagination: { page: number; limit: number; total: number; totalPages: number };
    }>
  >('/alumni/admin/profiles', { params });
  return data.data;
}

export async function verifyAlumniProfile(
  profileId: string,
  isVerified: boolean,
): Promise<AlumniProfileItem> {
  const { data } = await api.patch<ApiResponse<AlumniProfileItem>>(
    `/alumni/profiles/${profileId}/verify`,
    { isVerified },
  );
  return data.data;
}

export async function sendMentorshipRequest(payload: {
  alumniId: string;
  message: string;
  topics: string[];
}): Promise<MentorshipRequestItem> {
  const { data } = await api.post<ApiResponse<MentorshipRequestItem>>(
    '/alumni/mentorship/requests',
    payload,
  );
  return data.data;
}

export async function fetchMyMentorshipRequests(): Promise<MentorshipRequestItem[]> {
  const { data } = await api.get<ApiResponse<MentorshipRequestItem[]>>(
    '/alumni/mentorship/requests/me',
  );
  return data.data;
}

export async function fetchAlumniDashboard(): Promise<AlumniDashboardResponse> {
  const { data } = await api.get<ApiResponse<AlumniDashboardResponse>>('/alumni/dashboard');
  return data.data;
}

export async function respondToMentorshipRequest(
  requestId: string,
  payload: { action: 'ACCEPT' | 'DECLINE'; responseNote?: string | null },
): Promise<MentorshipRequestItem> {
  const { data } = await api.patch<ApiResponse<MentorshipRequestItem>>(
    `/alumni/mentorship/requests/${requestId}/respond`,
    payload,
  );
  return data.data;
}

export async function cancelMentorshipRequest(requestId: string): Promise<void> {
  await api.patch(`/alumni/mentorship/requests/${requestId}/cancel`);
}

export async function fetchAlumniPosts(params: {
  type?: AlumniPostType;
  search?: string;
  company?: string;
  tag?: string;
  page?: number;
  limit?: number;
}): Promise<{
  items: AlumniPostItem[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}> {
  const { data } = await api.get<
    ApiResponse<{
      items: AlumniPostItem[];
      pagination: { page: number; limit: number; total: number; totalPages: number };
    }>
  >('/alumni/posts', { params });
  return data.data;
}

export async function createAlumniPost(payload: {
  type: AlumniPostType;
  title: string;
  content: string;
  company?: string | null;
  jobRole?: string | null;
  location?: string | null;
  applyUrl?: string | null;
  tags: string[];
}): Promise<AlumniPostItem> {
  const { data } = await api.post<ApiResponse<AlumniPostItem>>('/alumni/posts', payload);
  return data.data;
}

export async function deleteAlumniPost(postId: string): Promise<void> {
  await api.delete(`/alumni/posts/${postId}`);
}
