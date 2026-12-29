import {
  LibraryIssueStatus,
  LibraryReservationStatus,
  LibraryWaitlistStatus,
  Prisma,
} from '@prisma/client';
import { prisma } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';
import { registerScheduledJob } from '../../utils/jobRunner.util.js';
import { notify } from '../notifications/notifications.service.js';
import type {
  CreateBookInput,
  IssueBookInput,
  ListBooksQuery,
  UpdateBookInput,
} from './library.validation.js';

export const LIBRARY_CONFIG = {
  finePerDay: Number(process.env.LIBRARY_FINE_PER_DAY ?? 5),
  reservationHoldHours: Number(process.env.LIBRARY_RESERVATION_HOLD_HOURS ?? 48),
  maxBooksPerUser: Number(process.env.LIBRARY_MAX_BOOKS_PER_USER ?? 5),
  issueDays: Number(process.env.LIBRARY_ISSUE_DAYS ?? 14),
  maxRenewals: Number(process.env.LIBRARY_MAX_RENEWALS ?? 2),
};

export function calculateOverdueFine(
  dueDate: Date,
  referenceDate: Date = new Date(),
  finePerDay: number = LIBRARY_CONFIG.finePerDay,
): number {
  const diffMs = referenceDate.getTime() - dueDate.getTime();
  if (diffMs <= 0) return 0;
  const overdueDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  return overdueDays * finePerDay;
}

export function canRenewIssue(
  renewalCount: number,
  maxRenewals: number = LIBRARY_CONFIG.maxRenewals,
): boolean {
  return renewalCount < maxRenewals;
}

export function canUserBorrowMore(
  activeCount: number,
  maxBooks: number = LIBRARY_CONFIG.maxBooksPerUser,
): boolean {
  return activeCount < maxBooks;
}

export async function listBooks(query: ListBooksQuery) {
  const where: Prisma.LibraryBookWhereInput = {};
  if (query.search) {
    where.OR = [
      { title: { contains: query.search, mode: 'insensitive' } },
      { author: { contains: query.search, mode: 'insensitive' } },
      { isbn: { contains: query.search, mode: 'insensitive' } },
    ];
  }
  if (query.category) {
    where.category = { equals: query.category, mode: 'insensitive' };
  }
  if (query.author) {
    where.author = { contains: query.author, mode: 'insensitive' };
  }
  if (query.availableOnly) {
    where.availableCopies = { gt: 0 };
  }

  const skip = (query.page - 1) * query.limit;
  const [items, total] = await Promise.all([
    prisma.libraryBook.findMany({
      where,
      orderBy: { [query.sortBy]: query.sortOrder },
      skip,
      take: query.limit,
    }),
    prisma.libraryBook.count({ where }),
  ]);

  return {
    items,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getBookById(id: string) {
  const book = await prisma.libraryBook.findUnique({
    where: { id },
    include: {
      _count: {
        select: {
          reservations: { where: { status: LibraryReservationStatus.PENDING } },
          waitlists: { where: { status: LibraryWaitlistStatus.WAITING } },
          issues: {
            where: { status: { in: [LibraryIssueStatus.ISSUED, LibraryIssueStatus.OVERDUE] } },
          },
        },
      },
    },
  });
  if (!book) throw new AppError('Book not found', 404);
  return book;
}

export async function createBook(input: CreateBookInput) {
  return prisma.libraryBook.create({
    data: {
      ...input,
      availableCopies: input.totalCopies,
    },
  });
}

export async function updateBook(id: string, input: UpdateBookInput) {
  const existing = await prisma.libraryBook.findUnique({ where: { id } });
  if (!existing) throw new AppError('Book not found', 404);

  let availableCopies = existing.availableCopies;
  if (input.totalCopies !== undefined) {
    const diff = input.totalCopies - existing.totalCopies;
    availableCopies = Math.max(0, existing.availableCopies + diff);
  }

  return prisma.libraryBook.update({
    where: { id },
    data: { ...input, availableCopies },
  });
}

export async function deleteBook(id: string) {
  const existing = await prisma.libraryBook.findUnique({ where: { id } });
  if (!existing) throw new AppError('Book not found', 404);
  await prisma.libraryBook.delete({ where: { id } });
}

export async function reserveBook(bookId: string, userId: string) {
  const book = await prisma.libraryBook.findUnique({ where: { id: bookId } });
  if (!book) throw new AppError('Book not found', 404);
  if (book.availableCopies <= 0) {
    throw new AppError('No copies available. You can join the waitlist instead.', 400);
  }

  const activeIssues = await prisma.libraryIssue.count({
    where: { userId, status: { in: [LibraryIssueStatus.ISSUED, LibraryIssueStatus.OVERDUE] } },
  });
  const activeReservations = await prisma.libraryReservation.count({
    where: { userId, status: LibraryReservationStatus.PENDING },
  });
  if (!canUserBorrowMore(activeIssues + activeReservations)) {
    throw new AppError(
      `Maximum limit of ${LIBRARY_CONFIG.maxBooksPerUser} active books/reservations reached`,
      400,
    );
  }

  const existingRes = await prisma.libraryReservation.findFirst({
    where: { bookId, userId, status: LibraryReservationStatus.PENDING },
  });
  if (existingRes) {
    throw new AppError('You already have a pending reservation for this book', 409);
  }

  const expiresAt = new Date(Date.now() + LIBRARY_CONFIG.reservationHoldHours * 60 * 60 * 1000);

  return prisma.$transaction(async (tx) => {
    await tx.libraryBook.update({
      where: { id: bookId },
      data: { availableCopies: { decrement: 1 } },
    });
    return tx.libraryReservation.create({
      data: { bookId, userId, expiresAt },
      include: { book: true },
    });
  });
}

export async function cancelReservation(reservationId: string, userId: string, isStaff: boolean) {
  const res = await prisma.libraryReservation.findUnique({ where: { id: reservationId } });
  if (!res) throw new AppError('Reservation not found', 404);
  if (!isStaff && res.userId !== userId) throw new AppError('Forbidden', 403);
  if (res.status !== LibraryReservationStatus.PENDING) {
    throw new AppError('Only pending reservations can be cancelled', 400);
  }

  await prisma.$transaction(async (tx) => {
    await tx.libraryReservation.update({
      where: { id: reservationId },
      data: { status: LibraryReservationStatus.CANCELLED },
    });
    await tx.libraryBook.update({
      where: { id: res.bookId },
      data: { availableCopies: { increment: 1 } },
    });
  });

  await notifyNextWaitlistUser(res.bookId);
}

export async function joinWaitlist(bookId: string, userId: string) {
  const book = await prisma.libraryBook.findUnique({ where: { id: bookId } });
  if (!book) throw new AppError('Book not found', 404);
  if (book.availableCopies > 0) {
    throw new AppError('Copies are available; please reserve the book directly', 400);
  }

  return prisma.libraryWaitlist.upsert({
    where: { bookId_userId: { bookId, userId } },
    create: { bookId, userId, status: LibraryWaitlistStatus.WAITING },
    update: { status: LibraryWaitlistStatus.WAITING },
    include: { book: true },
  });
}

async function notifyNextWaitlistUser(bookId: string) {
  const next = await prisma.libraryWaitlist.findFirst({
    where: { bookId, status: LibraryWaitlistStatus.WAITING },
    orderBy: { createdAt: 'asc' },
    include: { book: true },
  });
  if (!next) return;

  await prisma.libraryWaitlist.update({
    where: { id: next.id },
    data: { status: LibraryWaitlistStatus.NOTIFIED, notifiedAt: new Date() },
  });

  void notify([next.userId], {
    type: 'SYSTEM',
    title: 'Book Available in Library',
    body: `"${next.book.title}" is now available for reservation.`,
    link: '/library',
    metadata: { bookId },
  }).catch(() => {});
}

export async function issueBook(input: IssueBookInput, issuedById: string) {
  const [book, targetUser] = await Promise.all([
    prisma.libraryBook.findUnique({ where: { id: input.bookId } }),
    prisma.user.findUnique({
      where: { id: input.userId },
      select: { id: true, isActive: true },
    }),
  ]);
  if (!book) throw new AppError('Book not found', 404);
  if (!targetUser || !targetUser.isActive) {
    throw new AppError('Active borrower account not found', 404);
  }

  const activeCount = await prisma.libraryIssue.count({
    where: {
      userId: input.userId,
      status: { in: [LibraryIssueStatus.ISSUED, LibraryIssueStatus.OVERDUE] },
    },
  });
  if (!canUserBorrowMore(activeCount)) {
    throw new AppError(
      `User has reached the maximum limit of ${LIBRARY_CONFIG.maxBooksPerUser} issued books`,
      400,
    );
  }

  const dueDate =
    input.dueDate ?? new Date(Date.now() + LIBRARY_CONFIG.issueDays * 24 * 60 * 60 * 1000);

  return prisma.$transaction(async (tx) => {
    if (input.reservationId) {
      const reservation = await tx.libraryReservation.findUnique({
        where: { id: input.reservationId },
      });
      if (!reservation || reservation.status !== LibraryReservationStatus.PENDING) {
        throw new AppError('Invalid or non-pending reservation', 400);
      }
      await tx.libraryReservation.update({
        where: { id: reservation.id },
        data: { status: LibraryReservationStatus.FULFILLED, fulfilledAt: new Date() },
      });
    } else {
      if (book.availableCopies <= 0) {
        throw new AppError('No copies available to issue', 400);
      }
      await tx.libraryBook.update({
        where: { id: input.bookId },
        data: { availableCopies: { decrement: 1 } },
      });
    }

    return tx.libraryIssue.create({
      data: {
        bookId: input.bookId,
        userId: input.userId,
        issuedById,
        dueDate,
      },
      include: {
        book: true,
        user: { select: { id: true, name: true, email: true, rollNumber: true } },
      },
    });
  });
}

export async function returnBook(issueId: string) {
  const issue = await prisma.libraryIssue.findUnique({
    where: { id: issueId },
    include: { book: true },
  });
  if (!issue) throw new AppError('Issue record not found', 404);
  if (issue.status === LibraryIssueStatus.RETURNED) {
    throw new AppError('Book already returned', 400);
  }

  const now = new Date();
  const fineAmount = calculateOverdueFine(issue.dueDate, now);

  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.libraryIssue.update({
      where: { id: issueId },
      data: {
        status: LibraryIssueStatus.RETURNED,
        returnedAt: now,
        fineAmount,
      },
      include: { book: true, user: { select: { id: true, name: true, email: true } } },
    });
    await tx.libraryBook.update({
      where: { id: issue.bookId },
      data: { availableCopies: { increment: 1 } },
    });
    return res;
  });

  await notifyNextWaitlistUser(issue.bookId);
  return updated;
}

export async function renewBook(issueId: string, userId: string, isStaff: boolean) {
  const issue = await prisma.libraryIssue.findUnique({ where: { id: issueId } });
  if (!issue) throw new AppError('Issue record not found', 404);
  if (!isStaff && issue.userId !== userId) throw new AppError('Forbidden', 403);
  if (issue.status !== LibraryIssueStatus.ISSUED) {
    throw new AppError('Only currently issued (non-overdue) books can be renewed', 400);
  }
  if (!canRenewIssue(issue.renewalCount)) {
    throw new AppError(`Maximum renewals (${LIBRARY_CONFIG.maxRenewals}) reached`, 400);
  }

  const newDueDate = new Date(
    issue.dueDate.getTime() + LIBRARY_CONFIG.issueDays * 24 * 60 * 60 * 1000,
  );
  return prisma.libraryIssue.update({
    where: { id: issueId },
    data: {
      dueDate: newDueDate,
      renewalCount: { increment: 1 },
    },
    include: { book: true },
  });
}

export async function markFinePaid(issueId: string) {
  const issue = await prisma.libraryIssue.findUnique({ where: { id: issueId } });
  if (!issue) throw new AppError('Issue record not found', 404);
  if (issue.fineAmount <= 0) throw new AppError('No fine on this issue', 400);
  if (issue.finePaid) throw new AppError('Fine is already paid', 400);

  return prisma.libraryIssue.update({
    where: { id: issueId },
    data: { finePaid: true, finePaidAt: new Date() },
    include: { book: true, user: { select: { id: true, name: true, email: true } } },
  });
}

export async function getMyBooks(userId: string) {
  const [reservations, issues, waitlists] = await Promise.all([
    prisma.libraryReservation.findMany({
      where: { userId, status: LibraryReservationStatus.PENDING },
      include: { book: true },
      orderBy: { reservedAt: 'desc' },
    }),
    prisma.libraryIssue.findMany({
      where: { userId },
      include: { book: true },
      orderBy: { issuedAt: 'desc' },
    }),
    prisma.libraryWaitlist.findMany({
      where: {
        userId,
        status: { in: [LibraryWaitlistStatus.WAITING, LibraryWaitlistStatus.NOTIFIED] },
      },
      include: { book: true },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  return { reservations, issues, waitlists };
}

export async function getLibrarianDashboard() {
  const [overdueIssues, pendingReservations, totalIssued, popularBooksRaw, fineHistory] =
    await Promise.all([
      prisma.libraryIssue.findMany({
        where: { status: LibraryIssueStatus.OVERDUE },
        include: {
          book: true,
          user: { select: { id: true, name: true, email: true, rollNumber: true } },
        },
        orderBy: { dueDate: 'asc' },
      }),
      prisma.libraryReservation.findMany({
        where: { status: LibraryReservationStatus.PENDING },
        include: {
          book: true,
          user: { select: { id: true, name: true, email: true, rollNumber: true } },
        },
        orderBy: { reservedAt: 'asc' },
      }),
      prisma.libraryIssue.count({
        where: { status: { in: [LibraryIssueStatus.ISSUED, LibraryIssueStatus.OVERDUE] } },
      }),
      prisma.libraryIssue.groupBy({
        by: ['bookId'],
        _count: { bookId: true },
        orderBy: { _count: { bookId: 'desc' } },
        take: 5,
      }),
      prisma.libraryIssue.findMany({
        where: { fineAmount: { gt: 0 } },
        include: {
          book: { select: { title: true, isbn: true } },
          user: { select: { id: true, name: true, email: true } },
        },
        orderBy: { issuedAt: 'desc' },
        take: 50,
      }),
    ]);

  const bookIds = popularBooksRaw.map((b) => b.bookId);
  const books = bookIds.length
    ? await prisma.libraryBook.findMany({ where: { id: { in: bookIds } } })
    : [];
  const bookMap = new Map(books.map((b) => [b.id, b]));
  const popularBooks = popularBooksRaw.map((item) => ({
    book: bookMap.get(item.bookId) ?? null,
    issueCount: item._count.bookId,
  }));

  return {
    totalIssued,
    overdueCount: overdueIssues.length,
    pendingReservationsCount: pendingReservations.length,
    overdueIssues,
    pendingReservations,
    popularBooks,
    fineHistory,
  };
}

export async function exportDashboardCsv(): Promise<string> {
  const issues = await prisma.libraryIssue.findMany({
    include: {
      book: { select: { title: true, isbn: true } },
      user: { select: { name: true, email: true, rollNumber: true } },
    },
    orderBy: { issuedAt: 'desc' },
  });

  const header =
    'IssueID,BookTitle,ISBN,Borrower,Email,RollNumber,Status,IssuedAt,DueDate,ReturnedAt,FineAmount,FinePaid';
  const rows = issues.map((i) =>
    [
      i.id,
      `"${i.book.title.replace(/"/g, '""')}"`,
      i.book.isbn,
      `"${i.user.name.replace(/"/g, '""')}"`,
      i.user.email,
      i.user.rollNumber ?? '',
      i.status,
      i.issuedAt.toISOString(),
      i.dueDate.toISOString(),
      i.returnedAt ? i.returnedAt.toISOString() : '',
      i.fineAmount,
      i.finePaid,
    ].join(','),
  );
  return [header, ...rows].join('\n');
}

export async function runLibraryScheduledJobs() {
  const now = new Date();

  const expiredReservations = await prisma.libraryReservation.findMany({
    where: {
      status: LibraryReservationStatus.PENDING,
      expiresAt: { lt: now },
    },
  });

  for (const res of expiredReservations) {
    await prisma.$transaction(async (tx) => {
      await tx.libraryReservation.update({
        where: { id: res.id },
        data: { status: LibraryReservationStatus.EXPIRED },
      });
      await tx.libraryBook.update({
        where: { id: res.bookId },
        data: { availableCopies: { increment: 1 } },
      });
    });
    await notifyNextWaitlistUser(res.bookId);
  }

  const newlyOverdue = await prisma.libraryIssue.findMany({
    where: {
      status: LibraryIssueStatus.ISSUED,
      dueDate: { lt: now },
    },
    include: { book: true },
  });

  if (newlyOverdue.length > 0) {
    await prisma.libraryIssue.updateMany({
      where: { id: { in: newlyOverdue.map((i) => i.id) } },
      data: { status: LibraryIssueStatus.OVERDUE },
    });

    for (const issue of newlyOverdue) {
      void notify([issue.userId], {
        type: 'SYSTEM',
        title: 'Library Book Overdue',
        body: `"${issue.book.title}" is overdue. Please return it to avoid further fines.`,
        link: '/library',
        metadata: { issueId: issue.id },
      }).catch(() => {});
    }
  }
}

export function startLibraryCron() {
  registerScheduledJob({
    name: 'library-maintenance',
    intervalMs: 15 * 60 * 1000,
    intervalEnvVar: 'CRON_LIBRARY_INTERVAL_MS',
    enabledEnvVar: 'CRON_LIBRARY_ENABLED',
    run: runLibraryScheduledJobs,
  });
}
