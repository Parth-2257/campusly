export interface LibraryBook {
  id: string;
  title: string;
  author: string;
  isbn: string;
  category: string;
  publisher?: string | null;
  edition?: string | null;
  coverImageKey?: string | null;
  totalCopies: number;
  availableCopies: number;
  shelfLocation: string;
  createdAt: string;
}

export interface LibraryReservation {
  id: string;
  bookId: string;
  userId: string;
  status: 'PENDING' | 'FULFILLED' | 'EXPIRED' | 'CANCELLED';
  reservedAt: string;
  expiresAt: string;
  book: LibraryBook;
  user?: { id: string; name: string; email: string; rollNumber?: string | null };
}

export interface LibraryIssue {
  id: string;
  bookId: string;
  userId: string;
  issuedAt: string;
  dueDate: string;
  returnedAt?: string | null;
  renewalCount: number;
  status: 'ISSUED' | 'RETURNED' | 'OVERDUE';
  fineAmount: number;
  finePaid: boolean;
  book: LibraryBook;
  user?: { id: string; name: string; email: string; rollNumber?: string | null };
}

export interface LibraryWaitlist {
  id: string;
  bookId: string;
  status: 'WAITING' | 'NOTIFIED' | 'CANCELLED';
  createdAt: string;
  book: LibraryBook;
}

export interface LibraryDashboard {
  totalIssued: number;
  overdueCount: number;
  pendingReservationsCount: number;
  overdueIssues: LibraryIssue[];
  pendingReservations: LibraryReservation[];
  popularBooks: Array<{ book: LibraryBook | null; issueCount: number }>;
  fineHistory: LibraryIssue[];
}
