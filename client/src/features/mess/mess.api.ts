import { api } from '../../lib/api';

export const messApi = {
  getMenu: async (hostelId?: string) =>
    (await api.get('/mess/menu', { params: { hostelId } })).data.data,
  upsertMenu: async (payload: {
    hostelId: string;
    dayOfWeek: string;
    breakfast: string;
    lunch: string;
    snacks: string;
    dinner: string;
  }) => (await api.put('/mess/menu', payload)).data.data,
  getMySkips: async () => (await api.get('/mess/skips/me')).data.data,
  skipMeal: async (payload: { mealDate: string; mealType: string; reason?: string }) =>
    (await api.post('/mess/skips', payload)).data.data,
  cancelSkip: async (id: string) => (await api.delete(`/mess/skips/${id}`)).data.data,
  getExpectedCounts: async (params?: { hostelId?: string; date?: string }) =>
    (await api.get('/mess/counts', { params })).data.data,
  rateMeal: async (payload: {
    mealDate: string;
    mealType: string;
    rating: number;
    comment?: string;
  }) => (await api.post('/mess/ratings', payload)).data.data,
  getFeedback: async (hostelId?: string) =>
    (await api.get('/mess/feedback', { params: { hostelId } })).data.data,
  listIssues: async (hostelId?: string) =>
    (await api.get('/mess/issues', { params: { hostelId } })).data.data,
  reportIssue: async (formData: FormData) =>
    (
      await api.post('/mess/issues', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
    ).data.data,
  updateIssue: async (id: string, payload: { status: string; wardenNote?: string }) =>
    (await api.patch(`/mess/issues/${id}`, payload)).data.data,
};
