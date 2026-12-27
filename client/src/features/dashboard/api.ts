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

export async function fetchPreferences(): Promise<UserPreferences> {
  const { data } = await api.get<ApiResponse<UserPreferences>>('/dashboard/preferences');
  return data.data;
}

export async function savePreferences(payload: Partial<UserPreferences>): Promise<UserPreferences> {
  const { data } = await api.put<ApiResponse<UserPreferences>>('/dashboard/preferences', payload);
  return data.data;
}

export async function fetchDashboardSummary(): Promise<DashboardSummary> {
  const { data } = await api.get<ApiResponse<DashboardSummary>>('/dashboard/summary');
  return data.data;
}

export async function searchCampus(q: string): Promise<GlobalSearchResults> {
  const { data } = await api.get<ApiResponse<GlobalSearchResults>>('/dashboard/search', {
    params: { q },
  });
  return data.data;
}
