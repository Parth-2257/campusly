import { api, downloadProtectedFile } from '../../lib/api';

export interface PeerNoteItem {
  id: string;
  title: string;
  description: string | null;
  unitOrTopic: string;
  semester: number | null;
  tags: string[];
  fileUrl: string | null;
  fileName: string | null;
  fileMimeType: string | null;
  fileSize: number | null;
  externalUrl: string | null;
  isVerified: boolean;
  downloadCount: number;
  averageRating: number;
  ratingCount: number;
  isBookmarked: boolean;
  createdAt: string;
  author: {
    id: string;
    name: string;
    role: string;
    reputationPoints: number;
    badge: { level: string; minPoints: number; color: string };
  };
  course: { id: string; code: string; name: string } | null;
  department: { id: string; code: string; name: string } | null;
  ratings: Array<{
    id: string;
    rating: number;
    review: string | null;
    createdAt: string;
    user: { id: string; name: string };
  }>;
}

export interface PeerNotesMeta {
  departments: Array<{ id: string; code: string; name: string }>;
  courses: Array<{
    id: string;
    code: string;
    name: string;
    departmentId: string;
    semester: number;
  }>;
  maxFileSizeMb: number;
  popularTags: Array<{ tag: string; count: number }>;
}

export interface PeerNotesLeaderboard {
  topUploaders: Array<{
    userId: string;
    name: string;
    departmentCode: string | null;
    notesCount: number;
    totalDownloads: number;
    reputationPoints: number;
    badge: { level: string };
  }>;
  mostHelpful: Array<{
    id: string;
    name: string;
    role: string;
    reputationPoints: number;
    department: { code: string } | null;
    badge: { level: string };
  }>;
}

export async function fetchPeerNotesMeta(): Promise<PeerNotesMeta> {
  const { data } = await api.get<{ data: PeerNotesMeta }>('/peernotes/meta');
  return data.data;
}

export async function fetchPeerNotes(params: {
  q?: string;
  courseId?: string;
  departmentId?: string;
  semester?: number;
  tag?: string;
  sort?: 'recent' | 'rating' | 'downloads';
  bookmarkedOnly?: boolean;
}) {
  const { data } = await api.get<{ data: { items: PeerNoteItem[] } }>('/peernotes', { params });
  return data.data;
}

export async function fetchPeerNotesLeaderboard(): Promise<PeerNotesLeaderboard> {
  const { data } = await api.get<{ data: PeerNotesLeaderboard }>('/peernotes/leaderboard');
  return data.data;
}

export async function createPeerNote(formData: FormData) {
  const { data } = await api.post('/peernotes', formData);
  return data.data;
}

export async function fetchPeerNotePreviewBlobUrl(id: string): Promise<string> {
  const response = await api.get<Blob>(`/peernotes/${id}/file`, { responseType: 'blob' });
  return URL.createObjectURL(response.data);
}

export async function downloadPeerNoteFile(id: string, fallbackName: string) {
  await downloadProtectedFile(`/peernotes/${id}/download`, fallbackName);
}

export async function ratePeerNote(id: string, rating: number, review?: string) {
  const { data } = await api.post(`/peernotes/${id}/rate`, { rating, review });
  return data.data;
}

export async function togglePeerNoteBookmark(id: string) {
  const { data } = await api.post<{ data: { bookmarked: boolean } }>(`/peernotes/${id}/bookmark`);
  return data.data;
}

export async function verifyPeerNote(id: string) {
  const { data } = await api.patch(`/peernotes/${id}/verify`);
  return data.data;
}

export async function deletePeerNote(id: string) {
  const { data } = await api.delete(`/peernotes/${id}`);
  return data.data;
}

export async function reportPeerNote(
  id: string,
  reason: 'COPYRIGHT' | 'WRONG_CONTENT' | 'SPAM' | 'OTHER',
  details?: string,
) {
  const { data } = await api.post(`/peernotes/${id}/report`, { reason, details });
  return data.data;
}
