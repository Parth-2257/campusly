import { api, type ApiResponse } from '../../lib/api';

export type LostFoundType = 'LOST' | 'FOUND';
export type LostFoundStatus = 'OPEN' | 'RESOLVED' | 'ARCHIVED';
export type LostFoundClaimStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type LostFoundReportStatus = 'OPEN' | 'REVIEWED' | 'DISMISSED';

export interface LostFoundMeta {
  categories: string[];
  locations: string[];
  defaultExpiryDays: number;
}

export interface LostFoundPoster {
  id: string;
  name: string;
  role: string;
  department: { id: string; code: string; name: string } | null;
}

export interface LostFoundItem {
  id: string;
  type: LostFoundType;
  title: string;
  description: string;
  category: string;
  location: string;
  itemDate: string;
  status: LostFoundStatus;
  expiresAt: string;
  resolvedAt: string | null;
  createdAt: string;
  poster: LostFoundPoster;
  isOwner: boolean;
  canModerate: boolean;
  photos: Array<{
    id: string;
    name: string;
    mimeType: string;
    size: number;
    url: string;
  }>;
  claimCount: number;
  reportCount?: number;
  myClaim: {
    id: string;
    status: LostFoundClaimStatus;
    message: string;
    reviewerNote: string | null;
    createdAt: string;
  } | null;
}

export interface LostFoundClaimItem {
  id: string;
  itemId: string;
  claimantId: string;
  message: string;
  contactNote: string | null;
  status: LostFoundClaimStatus;
  reviewerNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  claimant: LostFoundPoster;
}

export interface MyLostFoundClaimItem {
  id: string;
  itemId: string;
  message: string;
  contactNote: string | null;
  status: LostFoundClaimStatus;
  reviewerNote: string | null;
  createdAt: string;
  item: {
    id: string;
    type: LostFoundType;
    title: string;
    category: string;
    location: string;
    status: LostFoundStatus;
    poster: LostFoundPoster;
  };
}

export interface LostFoundReportItem {
  id: string;
  itemId: string;
  reason: string;
  status: LostFoundReportStatus;
  createdAt: string;
  reporter: { id: string; name: string; email: string; role: string };
  item: {
    id: string;
    type: LostFoundType;
    title: string;
    status: LostFoundStatus;
    location: string;
    poster: LostFoundPoster;
  };
}

export async function fetchLostFoundMeta(): Promise<LostFoundMeta> {
  const { data } = await api.get<ApiResponse<LostFoundMeta>>('/lostfound/meta');
  return data.data;
}

export async function fetchLostFoundItems(params: {
  search?: string;
  type?: LostFoundType;
  category?: string;
  location?: string;
  status?: LostFoundStatus;
  dateFrom?: string;
  mineOnly?: boolean;
  page?: number;
  limit?: number;
}): Promise<{
  items: LostFoundItem[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}> {
  const { data } = await api.get<
    ApiResponse<{
      items: LostFoundItem[];
      pagination: { page: number; limit: number; total: number; totalPages: number };
    }>
  >('/lostfound', { params });
  return data.data;
}

export async function createLostFoundItem(payload: {
  type: LostFoundType;
  title: string;
  description: string;
  category: string;
  location: string;
  itemDate: string;
  expiryDays?: number;
  photos: File[];
}): Promise<LostFoundItem> {
  const form = new FormData();
  form.append('type', payload.type);
  form.append('title', payload.title);
  form.append('description', payload.description);
  form.append('category', payload.category);
  form.append('location', payload.location);
  form.append('itemDate', payload.itemDate);
  if (payload.expiryDays) form.append('expiryDays', String(payload.expiryDays));
  for (const photo of payload.photos.slice(0, 3)) {
    form.append('photos', photo);
  }
  const { data } = await api.post<ApiResponse<LostFoundItem>>('/lostfound', form);
  return data.data;
}

export async function updateLostFoundStatus(
  id: string,
  status: LostFoundStatus,
): Promise<LostFoundItem> {
  const { data } = await api.patch<ApiResponse<LostFoundItem>>(`/lostfound/${id}`, { status });
  return data.data;
}

export async function deleteLostFoundItem(id: string): Promise<void> {
  await api.delete(`/lostfound/${id}`);
}

export async function submitLostFoundClaim(
  itemId: string,
  payload: { message: string; contactNote?: string },
): Promise<void> {
  await api.post(`/lostfound/${itemId}/claims`, payload);
}

export async function fetchItemClaims(itemId: string): Promise<LostFoundClaimItem[]> {
  const { data } = await api.get<ApiResponse<LostFoundClaimItem[]>>(`/lostfound/${itemId}/claims`);
  return data.data;
}

export async function fetchMyClaims(): Promise<MyLostFoundClaimItem[]> {
  const { data } = await api.get<ApiResponse<MyLostFoundClaimItem[]>>('/lostfound/my-claims');
  return data.data;
}

export async function reviewClaim(
  itemId: string,
  claimId: string,
  payload: { status: 'APPROVED' | 'REJECTED'; reviewerNote?: string },
): Promise<void> {
  await api.patch(`/lostfound/${itemId}/claims/${claimId}`, payload);
}

export async function reportLostFoundItem(itemId: string, reason: string): Promise<void> {
  await api.post(`/lostfound/${itemId}/report`, { reason });
}

export async function fetchLostFoundReports(): Promise<LostFoundReportItem[]> {
  const { data } = await api.get<ApiResponse<LostFoundReportItem[]>>('/lostfound/reports');
  return data.data;
}

export async function resolveLostFoundReport(
  reportId: string,
  status: 'REVIEWED' | 'DISMISSED',
): Promise<void> {
  await api.patch(`/lostfound/reports/${reportId}`, { status });
}
