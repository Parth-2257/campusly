import { api, type ApiResponse } from '../../lib/api';

export interface WidgetConfig {
  id: string;
  visible: boolean;
  order: number;
}

export interface UserPreferences {
  preferredLanguage: 'en' | 'hi';
  dashboardWidgets: WidgetConfig[];
}

export interface SearchResultItem {
  id: string;
  title: string;
  subtitle: string;
  link: string;
}

export interface GlobalSearchResults {
  events: SearchResultItem[];
  clubs: SearchResultItem[];
  places: SearchResultItem[];
  books: SearchResultItem[];
  courses: SearchResultItem[];
}

export interface DashboardSummary {
  role: string;
  today: string;
  todayClasses: Array<{
    id: string;
    courseCode: string;
    courseName: string;
    startTime: string;
    endTime: string;
    room: string;
  }>;
  attendanceAlerts: Array<{
    courseCode: string;
    courseName: string;
    percentage: number;
  }>;
  upcomingExams: Array<{
    id: string;
    title: string;
    courseCode: string;
    examDate: string;
    room: string;
  }>;
  pendingFees: Array<{
    id: string;
    name: string;
    dueRupees: number;
    dueDate: string;
    status: string;
  }>;
  libraryDues: Array<{
    id: string;
    title: string;
    dueDate: string;
    status: string;
    fineAmount: number;
  }>;
  announcements: Array<{
    id: string;
    title: string;
    createdAt: string;
    club: { name: string };
  }>;
  upcomingEvents: Array<{
    id: string;
    title: string;
    startTime: string;
    venue: string;
  }>;
  canteenPopular: Array<{
    id: string;
    name: string;
    price: number;
    isVeg: boolean;
  }>;
  adminStats: {
    totalUsers: number;
    pendingFeedback: number;
    openPlacements: number;
    activeEvents: number;
  } | null;
  teacherPending: {
    activeSessions: number;
    pendingSubmissions: number;
  } | null;
}

const DASHBOARD_PREFS_CACHE_PREFIX = 'campusly_dashboard_prefs_';
const DASHBOARD_SUMMARY_CACHE_PREFIX = 'campusly_dashboard_summary_';

function readDashboardCache<T>(prefix: string, userId?: string): T | null {
  if (!userId) return null;
  try {
    const raw = localStorage.getItem(`${prefix}${userId}`);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writeDashboardCache<T>(prefix: string, userId: string | undefined, value: T): void {
  if (!userId) return;
  try {
    localStorage.setItem(`${prefix}${userId}`, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export const DASHBOARD_PREFS_PREFIX = DASHBOARD_PREFS_CACHE_PREFIX;

export async function fetchPreferences(userId?: string): Promise<UserPreferences> {
  try {
    const { data } = await api.get<ApiResponse<UserPreferences>>('/dashboard/preferences');
    writeDashboardCache(DASHBOARD_PREFS_CACHE_PREFIX, userId, data.data);
    return data.data;
  } catch (err) {
    const cached = readDashboardCache<UserPreferences>(DASHBOARD_PREFS_CACHE_PREFIX, userId);
    if (cached) return cached;
    throw err;
  }
}

export async function savePreferences(payload: Partial<UserPreferences>): Promise<UserPreferences> {
  const { data } = await api.put<ApiResponse<UserPreferences>>('/dashboard/preferences', payload);
  return data.data;
}

export async function fetchDashboardSummary(userId?: string): Promise<DashboardSummary> {
  try {
    const { data } = await api.get<ApiResponse<DashboardSummary>>('/dashboard/summary');
    writeDashboardCache(DASHBOARD_SUMMARY_CACHE_PREFIX, userId, data.data);
    return data.data;
  } catch (err) {
    const cached = readDashboardCache<DashboardSummary>(DASHBOARD_SUMMARY_CACHE_PREFIX, userId);
    if (cached) return cached;
    throw err;
  }
}

export async function searchCampus(q: string): Promise<GlobalSearchResults> {
  const { data } = await api.get<ApiResponse<GlobalSearchResults>>('/dashboard/search', {
    params: { q },
  });
  return data.data;
}
