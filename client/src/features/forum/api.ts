import { api } from '../../lib/api';

export interface ReputationBadge {
  level: string;
  minPoints: number;
  color: string;
}

export interface ForumAuthor {
  id: string | null;
  name: string;
  role: string | null;
  reputationPoints: number | null;
  badge: ReputationBadge | null;
}

export interface ForumQuestionSummary {
  id: string;
  title: string;
  body: string;
  tags: string[];
  courseId: string | null;
  departmentId: string | null;
  authorId: string | null;
  isOwner: boolean;
  isAnonymous: boolean;
  isLocked: boolean;
  isHidden: boolean;
  acceptedAnswerId: string | null;
  voteScore: number;
  answerCount: number;
  viewCount: number;
  myVote: number;
  isFollowed: boolean;
  createdAt: string;
  updatedAt: string;
  author: ForumAuthor | null;
  course: { id: string; code: string; name: string } | null;
  department: { id: string; code: string; name: string } | null;
  images: Array<{ id: string; fileName: string; fileMimeType: string; fileSize: number }>;
}

export interface ForumCommentItem {
  id: string;
  body: string;
  createdAt: string;
  author: { id: string; name: string; role: string };
}

export interface ForumAnswerItem {
  id: string;
  questionId: string;
  body: string;
  voteScore: number;
  isAccepted: boolean;
  isVerifiedByFaculty: boolean;
  verifiedAt: string | null;
  verifiedBy: { id: string; name: string; role: string } | null;
  myVote: number;
  createdAt: string;
  author: ForumAuthor;
  comments: ForumCommentItem[];
}

export interface ForumQuestionDetail extends ForumQuestionSummary {
  comments: ForumCommentItem[];
  answers: ForumAnswerItem[];
}

export interface ForumMeta {
  departments: Array<{ id: string; code: string; name: string }>;
  courses: Array<{
    id: string;
    code: string;
    name: string;
    departmentId: string;
    semester: number;
  }>;
  popularTags: Array<{ tag: string; count: number }>;
  followedTags: string[];
}

export interface ReputationSummary {
  points: number;
  badge: ReputationBadge;
  recentEvents: Array<{
    id: string;
    sourceType: string;
    points: number;
    reason: string;
    createdAt: string;
  }>;
  leaderboard: Array<{
    id: string;
    name: string;
    role: string;
    reputationPoints: number;
    badge: ReputationBadge;
    department: { code: string } | null;
  }>;
}

export interface ModerationQueueData {
  reports: Array<{
    id: string;
    reason: string;
    details: string | null;
    status: string;
    createdAt: string;
    reporter: { id: string; name: string; role: string };
    question: {
      id: string;
      title: string;
      isHidden: boolean;
      isLocked: boolean;
      author: { id: string; name: string };
    } | null;
    answer: {
      id: string;
      body: string;
      isHidden: boolean;
      questionId: string;
      author: { id: string; name: string };
    } | null;
  }>;
  logs: Array<{
    id: string;
    action: string;
    targetType: string;
    targetId: string;
    reason: string | null;
    createdAt: string;
    actor: { id: string; name: string; role: string };
  }>;
  suspensions: Array<{
    id: string;
    userId: string;
    reason: string;
    expiresAt: string;
    user: { id: string; name: string; email: string };
  }>;
}

export async function fetchForumMeta(): Promise<ForumMeta> {
  const { data } = await api.get<{ data: ForumMeta }>('/forum/meta');
  return data.data;
}

export async function fetchForumQuestions(params: {
  q?: string;
  tag?: string;
  courseId?: string;
  departmentId?: string;
  sort?: 'new' | 'top' | 'unanswered' | 'trending';
  followedOnly?: boolean;
  page?: number;
}) {
  const { data } = await api.get<{
    data: {
      items: ForumQuestionSummary[];
      pagination: { page: number; limit: number; total: number; totalPages: number };
    };
  }>('/forum', { params });
  return data.data;
}

export async function fetchSimilarQuestions(title: string): Promise<ForumQuestionSummary[]> {
  const { data } = await api.get<{ data: ForumQuestionSummary[] }>('/forum/similar', {
    params: { title },
  });
  return data.data;
}

export async function fetchForumQuestion(id: string): Promise<ForumQuestionDetail> {
  const { data } = await api.get<{ data: ForumQuestionDetail }>(`/forum/${id}`);
  return data.data;
}

export async function createForumQuestion(formData: FormData): Promise<ForumQuestionSummary> {
  const { data } = await api.post<{ data: ForumQuestionSummary }>('/forum', formData);
  return data.data;
}

export async function postForumAnswer(questionId: string, body: string) {
  const { data } = await api.post(`/forum/${questionId}/answers`, { body });
  return data.data;
}

export async function postForumComment(
  target: { questionId?: string; answerId?: string },
  body: string,
) {
  const path = target.questionId
    ? `/forum/${target.questionId}/comments`
    : `/forum/answers/${target.answerId}/comments`;
  const { data } = await api.post(path, { body });
  return data.data;
}

export async function voteForumQuestion(questionId: string, value: 1 | -1) {
  const { data } = await api.post<{ data: { id: string; voteScore: number; myVote: number } }>(
    `/forum/${questionId}/vote`,
    { value },
  );
  return data.data;
}

export async function voteForumAnswer(answerId: string, value: 1 | -1) {
  const { data } = await api.post<{ data: { id: string; voteScore: number; myVote: number } }>(
    `/forum/answers/${answerId}/vote`,
    { value },
  );
  return data.data;
}

export async function acceptForumAnswer(questionId: string, answerId: string) {
  const { data } = await api.patch(`/forum/${questionId}/answers/${answerId}/accept`);
  return data.data;
}

export async function verifyForumAnswer(answerId: string) {
  const { data } = await api.patch(`/forum/answers/${answerId}/verify`);
  return data.data;
}

export async function toggleFollowForumQuestion(questionId: string) {
  const { data } = await api.post<{ data: { followed: boolean } }>(`/forum/${questionId}/follow`);
  return data.data;
}

export async function toggleFollowForumTag(tag: string) {
  const { data } = await api.post<{ data: { tag: string; followed: boolean } }>(
    '/forum/tags/follow',
    { tag },
  );
  return data.data;
}

export async function reportForumContent(payload: {
  questionId?: string;
  answerId?: string;
  reason: string;
  details?: string;
}) {
  const { data } = await api.post('/forum/reports', payload);
  return data.data;
}

export async function fetchReputationSummary(): Promise<ReputationSummary> {
  const { data } = await api.get<{ data: ReputationSummary }>('/forum/reputation');
  return data.data;
}

export async function fetchModerationQueue(): Promise<ModerationQueueData> {
  const { data } = await api.get<{ data: ModerationQueueData }>('/forum/moderation');
  return data.data;
}

export async function moderateForumReport(
  reportId: string,
  action: 'HIDE' | 'DELETE' | 'RESTORE' | 'DISMISS',
  reason?: string,
) {
  const { data } = await api.patch(`/forum/moderation/reports/${reportId}`, { action, reason });
  return data.data;
}

export async function toggleLockForumQuestion(questionId: string, isLocked: boolean) {
  const { data } = await api.patch(`/forum/${questionId}/lock`, { isLocked });
  return data.data;
}

export async function suspendForumUser(userId: string, reason: string, durationHours: number) {
  const { data } = await api.post(`/forum/moderation/users/${userId}/suspend`, {
    reason,
    durationHours,
  });
  return data.data;
}

export async function unsuspendForumUser(userId: string) {
  const { data } = await api.post(`/forum/moderation/users/${userId}/unsuspend`);
  return data.data;
}
