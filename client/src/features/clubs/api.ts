import { api, type ApiResponse } from '../../lib/api';

export type ClubMemberRole = 'MEMBER' | 'LEADER';

export interface ClubMeta {
  categories: string[];
  clubs: Array<{ id: string; name: string; category: string }>;
  ledClubIds: string[];
  users: Array<{ id: string; name: string; email: string; role: string }>;
}

export interface ClubListItem {
  id: string;
  name: string;
  description: string;
  category: string;
  hasLogo: boolean;
  logoUrl: string | null;
  isActive: boolean;
  createdBy: { id: string; name: string; role: string };
  createdAt: string;
  memberCount: number;
  announcementCount: number;
  eventCount: number;
  myMembership: { id: string; role: ClubMemberRole; joinedAt: string } | null;
}

export interface ClubMemberItem {
  id: string;
  userId: string;
  role: ClubMemberRole;
  joinedAt: string;
  user: {
    id: string;
    name: string;
    role: string;
    year?: number | null;
    semester?: number | null;
    section?: string | null;
    designation?: string | null;
    department?: { id: string; code: string; name: string } | null;
  };
}

export interface ClubAnnouncementItem {
  id: string;
  clubId: string;
  authorId: string;
  title: string;
  content: string;
  createdAt: string;
  author: { id: string; name: string; role: string };
}

export interface ClubDetail {
  id: string;
  name: string;
  description: string;
  category: string;
  hasLogo: boolean;
  logoUrl: string | null;
  isActive: boolean;
  createdBy: { id: string; name: string; role: string };
  createdAt: string;
  myMembership: { id: string; role: ClubMemberRole; joinedAt: string } | null;
  canManage: boolean;
  members: ClubMemberItem[];
  announcements: ClubAnnouncementItem[];
  upcomingEvents: Array<{
    id: string;
    title: string;
    venue: string;
    startTime: string;
    endTime: string;
    capacity: number;
    category: string;
  }>;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export async function fetchClubsMeta(): Promise<ClubMeta> {
  const { data } = await api.get<ApiResponse<ClubMeta>>('/clubs/meta');
  return data.data;
}

export async function fetchClubs(params: {
  search?: string;
  category?: string;
  joinedOnly?: boolean;
  page?: number;
  limit?: number;
}): Promise<{ items: ClubListItem[]; pagination: PaginationMeta }> {
  const { data } = await api.get<
    ApiResponse<{ items: ClubListItem[]; pagination: PaginationMeta }>
  >('/clubs', { params });
  return data.data;
}

export async function fetchClubDetail(id: string): Promise<ClubDetail> {
  const { data } = await api.get<ApiResponse<ClubDetail>>(`/clubs/${id}`);
  return data.data;
}

export async function createClub(payload: {
  name: string;
  description: string;
  category: string;
  logo?: File | null;
}): Promise<ClubListItem> {
  const form = new FormData();
  form.append('name', payload.name);
  form.append('description', payload.description);
  form.append('category', payload.category);
  if (payload.logo) form.append('logo', payload.logo);
  const { data } = await api.post<ApiResponse<ClubListItem>>('/clubs', form);
  return data.data;
}

export async function updateClub(
  id: string,
  payload: { name?: string; description?: string; category?: string; logo?: File | null },
): Promise<ClubListItem> {
  const form = new FormData();
  if (payload.name !== undefined) form.append('name', payload.name);
  if (payload.description !== undefined) form.append('description', payload.description);
  if (payload.category !== undefined) form.append('category', payload.category);
  if (payload.logo) form.append('logo', payload.logo);
  const { data } = await api.patch<ApiResponse<ClubListItem>>(`/clubs/${id}`, form);
  return data.data;
}

export async function joinClub(id: string): Promise<void> {
  await api.post(`/clubs/${id}/join`);
}

export async function leaveClub(id: string): Promise<void> {
  await api.delete(`/clubs/${id}/leave`);
}

export async function upsertClubMember(
  clubId: string,
  payload: { userId?: string; email?: string; role: ClubMemberRole },
): Promise<ClubMemberItem> {
  const { data } = await api.post<ApiResponse<ClubMemberItem>>(`/clubs/${clubId}/members`, payload);
  return data.data;
}

export async function updateClubMemberRole(
  clubId: string,
  userId: string,
  role: ClubMemberRole,
): Promise<ClubMemberItem> {
  const { data } = await api.patch<ApiResponse<ClubMemberItem>>(
    `/clubs/${clubId}/members/${userId}`,
    { role },
  );
  return data.data;
}

export async function removeClubMember(clubId: string, userId: string): Promise<void> {
  await api.delete(`/clubs/${clubId}/members/${userId}`);
}

export async function createClubAnnouncement(
  clubId: string,
  payload: { title: string; content: string },
): Promise<ClubAnnouncementItem> {
  const { data } = await api.post<ApiResponse<ClubAnnouncementItem>>(
    `/clubs/${clubId}/announcements`,
    payload,
  );
  return data.data;
}

export async function deleteClubAnnouncement(
  clubId: string,
  announcementId: string,
): Promise<void> {
  await api.delete(`/clubs/${clubId}/announcements/${announcementId}`);
}
