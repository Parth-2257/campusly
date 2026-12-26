import { api, type ApiResponse } from '../../lib/api';

export type FeedbackCategory =
  'ACADEMICS' | 'FACULTY' | 'HOSTEL' | 'CANTEEN' | 'INFRASTRUCTURE' | 'HARASSMENT' | 'OTHER';

export type FeedbackStatus = 'SUBMITTED' | 'UNDER_REVIEW' | 'RESOLVED' | 'REJECTED';

export interface FeedbackAccess {
  isAdmin: boolean;
  isCommittee: boolean;
  canReview: boolean;
  canViewSensitive: boolean;
}

export interface FeedbackReviewer {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface FeedbackRecord {
  id: string;
  trackingCode: string;
  isAnonymous: boolean;
  category: FeedbackCategory;
  title: string;
  description: string;
  hasPhoto: boolean;
  photoName: string | null;
  status: FeedbackStatus;
  assignedToId: string | null;
  assignedTo: FeedbackReviewer | null;
  submitter: FeedbackReviewer | null;
  officialResponse: string | null;
  respondedAt: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TrackedFeedback {
  trackingCode: string;
  category: FeedbackCategory;
  title: string;
  description: string;
  hasPhoto: boolean;
  status: FeedbackStatus;
  officialResponse: string | null;
  respondedAt: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FeedbackStats {
  total: number;
  anonymousCount: number;
  namedCount: number;
  byCategory: Record<FeedbackCategory, number>;
  byStatus: Record<FeedbackStatus, number>;
  averageResolutionHours: number | null;
  resolvedCount: number;
}

export interface EvaluableCourse {
  id: string;
  code: string;
  name: string;
  semester: number;
  credits: number;
  department: { id: string; code: string; name: string };
  teacher: { id: string; name: string; designation: string | null } | null;
  alreadySubmitted: boolean;
}

export interface CourseSummaryItem {
  id: string;
  code: string;
  name: string;
  department: { id: string; code: string; name: string };
  teacher: { id: string; name: string } | null;
  _count: { courseFeedbacks: number };
}

export interface CourseFeedbackSummary {
  course: {
    id: string;
    code: string;
    name: string;
    department: { id: string; code: string; name: string };
    teacher: { id: string; name: string } | null;
  };
  semesterLabel: string;
  responseCount: number;
  belowAnonymityThreshold: boolean;
  averages: {
    teaching: number;
    content: number;
    communication: number;
    overall: number;
  };
  ratingDistribution: Record<number, number>;
  comments: string[];
}

export const FEEDBACK_CATEGORIES: FeedbackCategory[] = [
  'ACADEMICS',
  'FACULTY',
  'HOSTEL',
  'CANTEEN',
  'INFRASTRUCTURE',
  'HARASSMENT',
  'OTHER',
];

export const FEEDBACK_STATUSES: FeedbackStatus[] = [
  'SUBMITTED',
  'UNDER_REVIEW',
  'RESOLVED',
  'REJECTED',
];

export async function fetchFeedbackAccess(): Promise<FeedbackAccess> {
  const { data } = await api.get<ApiResponse<FeedbackAccess>>('/feedback/access');
  return data.data;
}

export async function submitFeedback(formData: FormData): Promise<{
  trackingCode: string;
  category: FeedbackCategory;
  status: FeedbackStatus;
  isAnonymous: boolean;
  createdAt: string;
}> {
  const { data } = await api.post<
    ApiResponse<{
      trackingCode: string;
      category: FeedbackCategory;
      status: FeedbackStatus;
      isAnonymous: boolean;
      createdAt: string;
    }>
  >('/feedback', formData);
  return data.data;
}

export async function trackFeedback(trackingCode: string): Promise<TrackedFeedback> {
  const { data } = await api.get<ApiResponse<TrackedFeedback>>(
    `/feedback/track/${encodeURIComponent(trackingCode.trim().toUpperCase())}`,
  );
  return data.data;
}

export async function fetchMyFeedback(): Promise<Array<TrackedFeedback & { id: string }>> {
  const { data } =
    await api.get<ApiResponse<Array<TrackedFeedback & { id: string }>>>('/feedback/mine');
  return data.data;
}

export async function fetchFeedbackList(params: {
  category?: string;
  status?: string;
  from?: string;
  to?: string;
  search?: string;
  page?: number;
  limit?: number;
}): Promise<{
  items: FeedbackRecord[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}> {
  const { data } = await api.get<
    ApiResponse<{
      items: FeedbackRecord[];
      pagination: { page: number; limit: number; total: number; totalPages: number };
    }>
  >('/feedback', { params });
  return data.data;
}

export async function updateFeedbackItem(
  id: string,
  payload: {
    status?: FeedbackStatus;
    assignedToId?: string | null;
    officialResponse?: string | null;
  },
): Promise<FeedbackRecord> {
  const { data } = await api.patch<ApiResponse<FeedbackRecord>>(`/feedback/${id}`, payload);
  return data.data;
}

export async function fetchFeedbackStats(): Promise<FeedbackStats> {
  const { data } = await api.get<ApiResponse<FeedbackStats>>('/feedback/stats');
  return data.data;
}

export async function fetchFeedbackReviewers(): Promise<FeedbackReviewer[]> {
  const { data } = await api.get<ApiResponse<FeedbackReviewer[]>>('/feedback/reviewers');
  return data.data;
}

export async function fetchEvaluableCourses(): Promise<{
  semesterLabel: string;
  courses: EvaluableCourse[];
}> {
  const { data } = await api.get<
    ApiResponse<{ semesterLabel: string; courses: EvaluableCourse[] }>
  >('/feedback/courses/evaluate');
  return data.data;
}

export async function submitCourseFeedback(payload: {
  courseId: string;
  semesterLabel: string;
  teachingRating: number;
  contentRating: number;
  communicationRating: number;
  overallRating: number;
  comment?: string;
}) {
  const { data } = await api.post<ApiResponse<{ submitted: boolean }>>(
    '/feedback/courses/evaluate',
    payload,
  );
  return data.data;
}

export async function fetchCourseSummaryList(): Promise<CourseSummaryItem[]> {
  const { data } = await api.get<ApiResponse<CourseSummaryItem[]>>('/feedback/courses/summary');
  return data.data;
}

export async function fetchCourseFeedbackSummary(
  courseId: string,
  semesterLabel?: string,
): Promise<CourseFeedbackSummary> {
  const { data } = await api.get<ApiResponse<CourseFeedbackSummary>>(
    `/feedback/courses/${courseId}/summary`,
    { params: semesterLabel ? { semesterLabel } : undefined },
  );
  return data.data;
}
