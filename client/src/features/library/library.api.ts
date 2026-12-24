import { api } from '../../lib/api';
import type {
  LibraryBook,
  LibraryDashboard,
  LibraryIssue,
  LibraryReservation,
  LibraryWaitlist,
} from './library.types';

export const libraryApi = {
  listBooks: async (params?: {
    search?: string;
    category?: string;
    availableOnly?: boolean;
    sortBy?: string;
    sortOrder?: string;
    page?: number;
  }) => {
    const res = await api.get<{
      data: {
        items: LibraryBook[];
        pagination: { total: number; page: number; totalPages: number };
      };
    }>('/library/books', { params });
    return res.data.data;
  },

  createBook: async (payload: Partial<LibraryBook>) => {
    const res = await api.post<{ data: LibraryBook }>('/library/books', payload);
    return res.data.data;
  },

  updateBook: async (id: string, payload: Partial<LibraryBook>) => {
    const res = await api.patch<{ data: LibraryBook }>(`/library/books/${id}`, payload);
    return res.data.data;
  },

  deleteBook: async (id: string) => {
    await api.delete(`/library/books/${id}`);
  },

  reserveBook: async (bookId: string) => {
    const res = await api.post<{ data: LibraryReservation }>(`/library/books/${bookId}/reserve`);
    return res.data.data;
  },

  cancelReservation: async (id: string) => {
    await api.delete(`/library/reservations/${id}`);
  },

  joinWaitlist: async (bookId: string) => {
    const res = await api.post<{ data: LibraryWaitlist }>(`/library/books/${bookId}/waitlist`);
    return res.data.data;
  },

  issueBook: async (payload: { bookId: string; userId: string; reservationId?: string }) => {
    const res = await api.post<{ data: LibraryIssue }>('/library/issues', payload);
    return res.data.data;
  },

  returnBook: async (issueId: string) => {
    const res = await api.post<{ data: LibraryIssue }>(`/library/issues/${issueId}/return`);
    return res.data.data;
  },

  renewBook: async (issueId: string) => {
    const res = await api.post<{ data: LibraryIssue }>(`/library/issues/${issueId}/renew`);
    return res.data.data;
  },

  markFinePaid: async (issueId: string) => {
    const res = await api.post<{ data: LibraryIssue }>(`/library/issues/${issueId}/pay-fine`);
    return res.data.data;
  },

  getMyBooks: async () => {
    const res = await api.get<{
      data: {
        reservations: LibraryReservation[];
        issues: LibraryIssue[];
        waitlists: LibraryWaitlist[];
      };
    }>('/library/my-books');
    return res.data.data;
  },

  getDashboard: async () => {
    const res = await api.get<{ data: LibraryDashboard }>('/library/dashboard');
    return res.data.data;
  },

  exportCsvUrl: () => `${api.defaults.baseURL}/library/dashboard/export`,
};
