import { api, fetchProtectedImageUrl, type ApiResponse } from '../../lib/api';

export type DoubtFilterOption = 'all' | 'unanswered' | 'solved';
export type DoubtSortOption = 'newest' | 'most_voted';

export interface DoubtComment {
  id: string;
  questionId: string | null;
  answerId: string | null;
  parentId: string | null;
  authorId: string;
  content: string;
  createdAt: string;
  author: { id: string; name: string; role: string };
  replies: DoubtComment[];
}

export interface DoubtAnswer {
  id: string;
  questionId: string;
  authorId: string;
  content: string;
  voteScore: number;
  isVerified: boolean;
  verifiedBy: { id: string; name: string; role: string } | null;
  verifiedAt: string | null;
  isBestAnswer: boolean;
  createdAt: string;
  author: { id: string; name: string; role: string };
  myVote: number;
  comments: DoubtComment[];
}

export interface DoubtQuestionSummary {
  id: string;
  title: string;
  description: string;
  courseId: string;
  authorId: string;
  tags: string[];
  hasImage: boolean;
  imageName: string | null;
  voteScore: number;
  answerCount: number;
  bestAnswerId: string | null;
  status: 'OPEN' | 'SOLVED';
  createdAt: string;
  course: { id: string; code: string; name: string };
  author: { id: string; name: string; role: string };
  myVote: number;
}

export interface DoubtQuestionDetail extends DoubtQuestionSummary {
  isOwner: boolean;
  comments: DoubtComment[];
  answers: DoubtAnswer[];
}

export interface DoubtsMeta {
  courses: Array<{ id: string; code: string; name: string }>;
  tags: string[];
}

export interface PaginatedDoubts {
  items: DoubtQuestionSummary[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export async function fetchDoubtsMeta(): Promise<DoubtsMeta> {
  const { data } = await api.get<ApiResponse<DoubtsMeta>>('/doubts/meta');
  return data.data;
}

export async function fetchDoubts(params: {
  search?: string;
  courseId?: string;
  tag?: string;
  filter?: DoubtFilterOption;
  sort?: DoubtSortOption;
  page?: number;
  limit?: number;
}): Promise<PaginatedDoubts> {
  const { data } = await api.get<ApiResponse<PaginatedDoubts>>('/doubts', { params });
  return data.data;
}

export async function fetchDoubtDetail(id: string): Promise<DoubtQuestionDetail> {
  const { data } = await api.get<ApiResponse<DoubtQuestionDetail>>(`/doubts/${id}`);
  return data.data;
}

export async function createDoubtQuestion(formData: FormData): Promise<DoubtQuestionSummary> {
  const { data } = await api.post<ApiResponse<DoubtQuestionSummary>>('/doubts', formData);
  return data.data;
}

export async function deleteDoubtQuestion(id: string): Promise<void> {
  await api.delete(`/doubts/${id}`);
}

export async function voteDoubtQuestion(
  id: string,
  value: 1 | -1,
): Promise<{ id: string; voteScore: number; myVote: number }> {
  const { data } = await api.post<ApiResponse<{ id: string; voteScore: number; myVote: number }>>(
    `/doubts/${id}/vote`,
    { value },
  );
  return data.data;
}

export async function postDoubtAnswer(questionId: string, content: string): Promise<DoubtAnswer> {
  const { data } = await api.post<ApiResponse<DoubtAnswer>>(`/doubts/${questionId}/answers`, {
    content,
  });
  return data.data;
}

export async function voteDoubtAnswer(
  answerId: string,
  value: 1 | -1,
): Promise<{ id: string; voteScore: number; myVote: number }> {
  const { data } = await api.post<ApiResponse<{ id: string; voteScore: number; myVote: number }>>(
    `/doubts/answers/${answerId}/vote`,
    { value },
  );
  return data.data;
}

export async function markBestDoubtAnswer(questionId: string, answerId: string): Promise<void> {
  await api.post(`/doubts/${questionId}/best-answer/${answerId}`);
}

export async function toggleVerifyDoubtAnswer(answerId: string): Promise<void> {
  await api.post(`/doubts/answers/${answerId}/verify`);
}

export async function addQuestionComment(
  questionId: string,
  content: string,
  parentId?: string | null,
): Promise<void> {
  await api.post(`/doubts/${questionId}/comments`, { content, parentId: parentId ?? null });
}

export async function addAnswerComment(
  answerId: string,
  content: string,
  parentId?: string | null,
): Promise<void> {
  await api.post(`/doubts/answers/${answerId}/comments`, { content, parentId: parentId ?? null });
}

export function fetchDoubtImageObjectUrl(questionId: string): Promise<string> {
  return fetchProtectedImageUrl(`/doubts/${questionId}/image`);
}
