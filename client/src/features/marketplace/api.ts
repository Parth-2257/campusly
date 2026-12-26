import { api, type ApiResponse } from '../../lib/api';

export type MarketplaceCategory =
  'BOOKS' | 'ELECTRONICS' | 'FURNITURE' | 'CYCLES' | 'CLOTHING' | 'OTHER';

export type MarketplaceCondition = 'NEW' | 'LIKE_NEW' | 'USED';
export type MarketplaceListingStatus = 'ACTIVE' | 'RESERVED' | 'SOLD' | 'EXPIRED' | 'HIDDEN';
export type MarketplaceInterestStatus = 'OPEN' | 'ACCEPTED' | 'DECLINED';
export type MarketplaceReportStatus = 'OPEN' | 'REVIEWED' | 'DISMISSED';

export interface MarketplaceUserSummary {
  id: string;
  name: string;
  avatarUrl?: string | null;
  role: string;
  department?: { id: string; code: string; name: string } | null;
  ratingAverage?: number | null;
  ratingCount?: number;
}

export interface MarketplacePhoto {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  sortOrder: number;
  url: string;
}

export interface MarketplaceInterest {
  id: string;
  listingId: string;
  buyerId: string;
  message: string;
  conversationId?: string | null;
  status: MarketplaceInterestStatus;
  createdAt: string;
  buyer: MarketplaceUserSummary;
}

export interface MarketplaceRating {
  id: string;
  rating: number;
  review?: string | null;
  createdAt: string;
  buyerId: string;
}

export interface MarketplaceListing {
  id: string;
  sellerId: string;
  buyerId?: string | null;
  title: string;
  description: string;
  category: MarketplaceCategory;
  condition: MarketplaceCondition;
  price: number;
  isFree: boolean;
  pickupLocation: string;
  status: MarketplaceListingStatus;
  hiddenReason?: string | null;
  expiresAt: string;
  soldAt?: string | null;
  createdAt: string;
  updatedAt: string;
  isSaved: boolean;
  seller: MarketplaceUserSummary;
  buyer?: MarketplaceUserSummary | null;
  photos: MarketplacePhoto[];
  rating?: MarketplaceRating | null;
  myInterest?: MarketplaceInterest | null;
  _count: { interests: number; savedBy: number };
}

export interface MarketplaceMeta {
  categories: MarketplaceCategory[];
  conditions: MarketplaceCondition[];
  statuses: MarketplaceListingStatus[];
  pickupLocations: string[];
  prohibitedCategories: string[];
  maxPhotos: number;
  expiryDays: number;
  maxListingsPerDay: number;
}

export interface MarketplaceReport {
  id: string;
  targetType: 'LISTING' | 'USER';
  reason: string;
  status: MarketplaceReportStatus;
  resolutionNote?: string | null;
  createdAt: string;
  reporter: MarketplaceUserSummary;
  reportedUser?: MarketplaceUserSummary | null;
  listing?: {
    id: string;
    title: string;
    status: MarketplaceListingStatus;
    sellerId: string;
  } | null;
}

export interface MarketplaceBan {
  id: string;
  userId: string;
  reason: string;
  createdAt: string;
  user: MarketplaceUserSummary;
  bannedBy: { id: string; name: string };
}

export async function fetchMarketplaceMeta(): Promise<MarketplaceMeta> {
  const { data } = await api.get<ApiResponse<MarketplaceMeta>>('/marketplace/meta');
  return data.data;
}

export async function fetchMarketplaceListings(params: {
  search?: string;
  category?: MarketplaceCategory;
  condition?: MarketplaceCondition;
  status?: MarketplaceListingStatus;
  isFree?: boolean;
  minPrice?: number;
  maxPrice?: number;
  mineOnly?: boolean;
  includeHidden?: boolean;
  sort?: 'newest' | 'price_asc' | 'price_desc';
  page?: number;
  limit?: number;
}): Promise<{
  items: MarketplaceListing[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}> {
  const { data } = await api.get<
    ApiResponse<{
      items: MarketplaceListing[];
      pagination: { page: number; limit: number; total: number; totalPages: number };
    }>
  >('/marketplace', { params });
  return data.data;
}

export async function fetchMarketplaceListing(id: string): Promise<MarketplaceListing> {
  const { data } = await api.get<ApiResponse<MarketplaceListing>>(`/marketplace/${id}`);
  return data.data;
}

export async function createMarketplaceListing(formData: FormData): Promise<MarketplaceListing> {
  const { data } = await api.post<ApiResponse<MarketplaceListing>>('/marketplace', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data.data;
}

export async function updateMarketplaceListing(
  id: string,
  payload: Partial<{
    title: string;
    description: string;
    category: MarketplaceCategory;
    condition: MarketplaceCondition;
    isFree: boolean;
    price: number;
    pickupLocation: string;
    status: 'ACTIVE' | 'RESERVED' | 'SOLD';
    buyerId: string;
  }>,
): Promise<MarketplaceListing> {
  const { data } = await api.patch<ApiResponse<MarketplaceListing>>(`/marketplace/${id}`, payload);
  return data.data;
}

export async function hideMarketplaceListing(
  id: string,
  hidden: boolean,
  reason?: string,
): Promise<MarketplaceListing> {
  const { data } = await api.patch<ApiResponse<MarketplaceListing>>(`/marketplace/${id}/hide`, {
    hidden,
    reason,
  });
  return data.data;
}

export async function deleteMarketplaceListing(id: string): Promise<void> {
  await api.delete(`/marketplace/${id}`);
}

export async function submitMarketplaceInterest(
  listingId: string,
  message: string,
): Promise<MarketplaceInterest> {
  const { data } = await api.post<ApiResponse<MarketplaceInterest>>(
    `/marketplace/${listingId}/interests`,
    { message },
  );
  return data.data;
}

export async function fetchListingInterests(listingId: string): Promise<MarketplaceInterest[]> {
  const { data } = await api.get<ApiResponse<MarketplaceInterest[]>>(
    `/marketplace/${listingId}/interests`,
  );
  return data.data;
}

export async function updateListingInterest(
  listingId: string,
  interestId: string,
  status: 'ACCEPTED' | 'DECLINED',
): Promise<MarketplaceInterest> {
  const { data } = await api.patch<ApiResponse<MarketplaceInterest>>(
    `/marketplace/${listingId}/interests/${interestId}`,
    { status },
  );
  return data.data;
}

export async function fetchSavedListings(): Promise<MarketplaceListing[]> {
  const { data } = await api.get<ApiResponse<MarketplaceListing[]>>('/marketplace/saved');
  return data.data;
}

export async function toggleSaveListing(listingId: string, save: boolean): Promise<void> {
  if (save) {
    await api.post(`/marketplace/${listingId}/save`);
  } else {
    await api.delete(`/marketplace/${listingId}/save`);
  }
}

export async function rateMarketplaceSeller(
  listingId: string,
  rating: number,
  review?: string,
): Promise<MarketplaceRating> {
  const { data } = await api.post<ApiResponse<MarketplaceRating>>(
    `/marketplace/${listingId}/rating`,
    { rating, review },
  );
  return data.data;
}

export async function submitMarketplaceReport(payload: {
  targetType: 'LISTING' | 'USER';
  listingId?: string;
  reportedUserId?: string;
  reason: string;
}): Promise<void> {
  await api.post('/marketplace/reports', payload);
}

export async function fetchMarketplaceReports(): Promise<MarketplaceReport[]> {
  const { data } = await api.get<ApiResponse<MarketplaceReport[]>>('/marketplace/reports');
  return data.data;
}

export async function resolveMarketplaceReport(
  reportId: string,
  payload: {
    status: 'REVIEWED' | 'DISMISSED';
    resolutionNote?: string;
    hideListing?: boolean;
    banUser?: boolean;
  },
): Promise<void> {
  await api.patch(`/marketplace/reports/${reportId}`, payload);
}

export async function fetchMarketplaceBans(): Promise<MarketplaceBan[]> {
  const { data } = await api.get<ApiResponse<MarketplaceBan[]>>('/marketplace/bans');
  return data.data;
}

export async function unbanMarketplaceUser(userId: string): Promise<void> {
  await api.delete(`/marketplace/bans/${userId}`);
}
