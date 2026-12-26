import { api, type ApiResponse } from '../../lib/api';

export type CampusPlaceCategory =
  | 'DEPARTMENT'
  | 'LIBRARY'
  | 'HOSTEL'
  | 'CANTEEN'
  | 'GROUND'
  | 'ADMIN_OFFICE'
  | 'ATM'
  | 'MEDICAL_ROOM'
  | 'PARKING'
  | 'ENTRANCE'
  | 'OTHER';

export interface CampusMapConfig {
  name: string;
  center: { latitude: number; longitude: number };
  zoom: number;
  categories: CampusPlaceCategory[];
}

export interface CampusPlace {
  id: string;
  name: string;
  category: CampusPlaceCategory;
  description: string | null;
  latitude: number;
  longitude: number;
  openingHours: string | null;
  buildingCode: string | null;
  floorInfo: string | null;
  contactInfo: string | null;
  hasPhoto: boolean;
  photoName: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export const PLACE_CATEGORY_LABELS: Record<CampusPlaceCategory, string> = {
  DEPARTMENT: 'Department',
  LIBRARY: 'Library',
  HOSTEL: 'Hostel',
  CANTEEN: 'Canteen',
  GROUND: 'Ground',
  ADMIN_OFFICE: 'Admin Office',
  ATM: 'ATM',
  MEDICAL_ROOM: 'Medical Room',
  PARKING: 'Parking',
  ENTRANCE: 'Entrance',
  OTHER: 'Other',
};

export const PLACE_CATEGORY_COLORS: Record<CampusPlaceCategory, string> = {
  DEPARTMENT: '#4f46e5',
  LIBRARY: '#0284c7',
  HOSTEL: '#7c3aed',
  CANTEEN: '#ea580c',
  GROUND: '#16a34a',
  ADMIN_OFFICE: '#334155',
  ATM: '#0d9488',
  MEDICAL_ROOM: '#e11d48',
  PARKING: '#64748b',
  ENTRANCE: '#ca8a04',
  OTHER: '#6b7280',
};

export async function fetchCampusPlaces(params: {
  category?: string;
  search?: string;
  includeInactive?: boolean;
}): Promise<{ config: CampusMapConfig; places: CampusPlace[] }> {
  const { data } = await api.get<ApiResponse<{ config: CampusMapConfig; places: CampusPlace[] }>>(
    '/campusmap/places',
    { params },
  );
  return data.data;
}

export async function createCampusPlace(formData: FormData): Promise<CampusPlace> {
  const { data } = await api.post<ApiResponse<CampusPlace>>('/campusmap/places', formData);
  return data.data;
}

export async function updateCampusPlace(id: string, formData: FormData): Promise<CampusPlace> {
  const { data } = await api.patch<ApiResponse<CampusPlace>>(`/campusmap/places/${id}`, formData);
  return data.data;
}

export async function deleteCampusPlace(id: string): Promise<{ id: string; deleted: boolean }> {
  const { data } = await api.delete<ApiResponse<{ id: string; deleted: boolean }>>(
    `/campusmap/places/${id}`,
  );
  return data.data;
}
