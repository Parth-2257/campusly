import { api, downloadProtectedFile, type ApiResponse } from '../../lib/api';

export type NoteSortOption = 'newest' | 'most_downloaded' | 'top_rated';

export interface NoteItem {
  id: string;
  title: string;
  description: string | null;
  subject: string;
  semester: number;
  tags: string[];
  courseId: string;
  departmentId: string;
  authorId: string;
  fileName: string;
  fileMimeType: string;
  fileSize: number;
  downloadCount: number;
  averageRating: number;
  ratingCount: number;
  createdAt: string;
  course: { id: string; code: string; name: string };
  department: { id: string; code: string; name: string };
  author: { id: string; name: string; role: string };
  isBookmarked: boolean;
  myRating: number | null;
  openReportCount: number;
  canEdit: boolean;
  canDelete: boolean;
}

export interface NotesMeta {
  departments: Array<{ id: string; code: string; name: string }>;
  courses: Array<{
    id: string;
    code: string;
    name: string;
    departmentId: string;
    semester: number;
  }>;
  tags: string[];
}

export interface PaginatedNotes {
  items: NoteItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface NoteReportItem {
  id: string;
  noteId: string;
  reason: string;
  status: 'OPEN' | 'REVIEWED' | 'DISMISSED';
  createdAt: string;
  note: {
    id: string;
    title: string;
    subject: string;
    fileName: string;
    course: { code: string; name: string };
    author: { id: string; name: string; email: string };
  };
  reporter: { id: string; name: string; email: string; role: string };
}

export async function fetchNotesMeta(): Promise<NotesMeta> {
  const { data } = await api.get<ApiResponse<NotesMeta>>('/notes/meta');
  return data.data;
}

export async function fetchNotes(params: {
  search?: string;
  courseId?: string;
  departmentId?: string;
  semester?: number;
  tag?: string;
  bookmarked?: boolean;
  sort?: NoteSortOption;
  page?: number;
  limit?: number;
}): Promise<PaginatedNotes> {
  const { data } = await api.get<ApiResponse<PaginatedNotes>>('/notes', { params });
  return data.data;
}

export async function uploadNote(formData: FormData): Promise<NoteItem> {
  const { data } = await api.post<ApiResponse<NoteItem>>('/notes', formData);
  return data.data;
}

export async function updateNote(
  id: string,
  payload: {
    title?: string;
    description?: string;
    courseId?: string;
    subject?: string;
    semester?: number;
    tags?: string[];
  },
): Promise<NoteItem> {
  const { data } = await api.patch<ApiResponse<NoteItem>>(`/notes/${id}`, payload);
  return data.data;
}

export async function deleteNote(id: string): Promise<{ id: string }> {
  const { data } = await api.delete<ApiResponse<{ id: string }>>(`/notes/${id}`);
  return data.data;
}

export async function downloadNoteFile(id: string, fileName: string): Promise<void> {
  return downloadProtectedFile(`/notes/${id}/download`, fileName);
}

export async function rateNote(
  id: string,
  rating: number,
): Promise<{ id: string; averageRating: number; ratingCount: number; myRating: number }> {
  const { data } = await api.post<
    ApiResponse<{ id: string; averageRating: number; ratingCount: number; myRating: number }>
  >(`/notes/${id}/rate`, { rating });
  return data.data;
}

export async function toggleNoteBookmark(
  id: string,
): Promise<{ noteId: string; bookmarked: boolean }> {
  const { data } = await api.post<ApiResponse<{ noteId: string; bookmarked: boolean }>>(
    `/notes/${id}/bookmark`,
  );
  return data.data;
}

export async function reportNote(id: string, reason: string): Promise<void> {
  await api.post(`/notes/${id}/report`, { reason });
}

export async function fetchNoteReports(): Promise<NoteReportItem[]> {
  const { data } = await api.get<ApiResponse<NoteReportItem[]>>('/notes/reports');
  return data.data;
}

export async function resolveNoteReport(
  reportId: string,
  status: 'REVIEWED' | 'DISMISSED',
): Promise<void> {
  await api.patch(`/notes/reports/${reportId}`, { status });
}
