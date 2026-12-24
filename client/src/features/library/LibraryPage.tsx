import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Clock, Download, Plus, Search, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { libraryApi } from './library.api';
import type { LibraryBook } from './library.types';

export default function LibraryPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isStaff = user?.role === 'LIBRARIAN' || user?.role === 'ADMIN';

  const [tab, setTab] = useState<'catalogue' | 'my-books' | 'dashboard'>('catalogue');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [sortBy, setSortBy] = useState('createdAt');
  const [showAddModal, setShowAddModal] = useState(false);
  const [form, setForm] = useState({
    title: '',
    author: '',
    isbn: '',
    category: 'Computer Science',
    publisher: '',
    edition: '',
    totalCopies: 3,
    shelfLocation: 'A-1',
  });

  const booksQuery = useQuery({
    queryKey: ['library-books', search, category, availableOnly, sortBy],
    queryFn: () =>
      libraryApi.listBooks({
        search: search || undefined,
        category: category || undefined,
        availableOnly,
        sortBy,
      }),
  });

  const myBooksQuery = useQuery({
    queryKey: ['library-my-books'],
    queryFn: libraryApi.getMyBooks,
    enabled: tab === 'my-books',
  });

  const dashboardQuery = useQuery({
    queryKey: ['library-dashboard'],
    queryFn: libraryApi.getDashboard,
    enabled: tab === 'dashboard' && isStaff,
  });

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['library-books'] });
    void queryClient.invalidateQueries({ queryKey: ['library-my-books'] });
    void queryClient.invalidateQueries({ queryKey: ['library-dashboard'] });
  };

  const reserveMutation = useMutation({
    mutationFn: libraryApi.reserveBook,
    onSuccess: invalidateAll,
  });
  const waitlistMutation = useMutation({
    mutationFn: libraryApi.joinWaitlist,
    onSuccess: invalidateAll,
  });
  const cancelResMutation = useMutation({
    mutationFn: libraryApi.cancelReservation,
    onSuccess: invalidateAll,
  });
  const renewMutation = useMutation({ mutationFn: libraryApi.renewBook, onSuccess: invalidateAll });
  const returnMutation = useMutation({
    mutationFn: libraryApi.returnBook,
    onSuccess: invalidateAll,
  });
  const payFineMutation = useMutation({
    mutationFn: libraryApi.markFinePaid,
    onSuccess: invalidateAll,
  });
  const issueMutation = useMutation({ mutationFn: libraryApi.issueBook, onSuccess: invalidateAll });
  const deleteBookMutation = useMutation({
    mutationFn: libraryApi.deleteBook,
    onSuccess: invalidateAll,
  });
  const createBookMutation = useMutation({
    mutationFn: libraryApi.createBook,
    onSuccess: () => {
      setShowAddModal(false);
      invalidateAll();
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Library</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Browse books, manage reservations, and track due dates
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setTab('catalogue')}
            className={`rounded-lg px-3 py-2 text-sm font-medium ${tab === 'catalogue' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}
          >
            Catalogue
          </button>
          <button
            onClick={() => setTab('my-books')}
            className={`rounded-lg px-3 py-2 text-sm font-medium ${tab === 'my-books' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}
          >
            My Books
          </button>
          {isStaff && (
            <button
              onClick={() => setTab('dashboard')}
              className={`rounded-lg px-3 py-2 text-sm font-medium ${tab === 'dashboard' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}
            >
              Librarian Dashboard
            </button>
          )}
        </div>
      </div>

      {tab === 'catalogue' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by title, author, or ISBN..."
                className="w-full rounded-lg border border-slate-300 bg-transparent py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:text-white"
              />
            </div>
            <input
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Category"
              className="rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-700 dark:text-white"
            />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-700 dark:text-white"
            >
              <option value="createdAt">Newest</option>
              <option value="title">Title</option>
              <option value="author">Author</option>
              <option value="availableCopies">Availability</option>
            </select>
            <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={availableOnly}
                onChange={(e) => setAvailableOnly(e.target.checked)}
              />
              Available only
            </label>
            {isStaff && (
              <button
                onClick={() => setShowAddModal(true)}
                className="ml-auto flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700"
              >
                <Plus className="h-4 w-4" /> Add Book
              </button>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {booksQuery.data?.items.map((book: LibraryBook) => (
              <div
                key={book.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400">
                      <BookOpen className="h-5 w-5 shrink-0" />
                      <h3 className="font-semibold text-slate-900 dark:text-white">{book.title}</h3>
                    </div>
                    {isStaff && (
                      <button
                        onClick={() => deleteBookMutation.mutate(book.id)}
                        className="text-slate-400 hover:text-red-500"
                        title="Delete book"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                    by {book.author}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="rounded bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
                      {book.category}
                    </span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
                      Shelf {book.shelfLocation}
                    </span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
                      ISBN: {book.isbn}
                    </span>
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                  <span
                    className={`text-xs font-medium ${book.availableCopies > 0 ? 'text-emerald-600' : 'text-amber-600'}`}
                  >
                    {book.availableCopies} / {book.totalCopies} available
                  </span>
                  {book.availableCopies > 0 ? (
                    <button
                      onClick={() => reserveMutation.mutate(book.id)}
                      disabled={reserveMutation.isPending}
                      className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                    >
                      Reserve
                    </button>
                  ) : (
                    <button
                      onClick={() => waitlistMutation.mutate(book.id)}
                      disabled={waitlistMutation.isPending}
                      className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700 disabled:opacity-50"
                    >
                      Join Waitlist
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'my-books' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-3 font-semibold text-slate-900 dark:text-white">
              Active & Past Issues
            </h2>
            <div className="space-y-2">
              {myBooksQuery.data?.issues.map((issue) => (
                <div
                  key={issue.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 p-3 dark:border-slate-800"
                >
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">{issue.book.title}</p>
                    <p className="text-xs text-slate-500">
                      Due: {new Date(issue.dueDate).toLocaleDateString()} • Status: {issue.status}
                      {issue.fineAmount > 0 &&
                        ` • Fine: ₹${issue.fineAmount} (${issue.finePaid ? 'Paid' : 'Unpaid'})`}
                    </p>
                  </div>
                  {issue.status === 'ISSUED' && (
                    <button
                      onClick={() => renewMutation.mutate(issue.id)}
                      className="rounded-lg border border-indigo-600 px-3 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950"
                    >
                      Renew ({issue.renewalCount}/2)
                    </button>
                  )}
                </div>
              ))}
              {!myBooksQuery.data?.issues.length && (
                <p className="text-sm text-slate-500">No issued books.</p>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-3 font-semibold text-slate-900 dark:text-white">
              Pending Reservations
            </h2>
            <div className="space-y-2">
              {myBooksQuery.data?.reservations.map((res) => (
                <div
                  key={res.id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 p-3 dark:border-slate-800"
                >
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">{res.book.title}</p>
                    <p className="flex items-center gap-1 text-xs text-slate-500">
                      <Clock className="h-3 w-3" /> Pickup by{' '}
                      {new Date(res.expiresAt).toLocaleString()}
                    </p>
                  </div>
                  <button
                    onClick={() => cancelResMutation.mutate(res.id)}
                    className="rounded-lg border border-red-500 px-3 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                  >
                    Cancel
                  </button>
                </div>
              ))}
              {!myBooksQuery.data?.reservations.length && (
                <p className="text-sm text-slate-500">No pending reservations.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'dashboard' && isStaff && dashboardQuery.data && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-sm text-slate-500">Total Issued</p>
              <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
                {dashboardQuery.data.totalIssued}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-sm text-slate-500">Overdue Books</p>
              <p className="mt-1 text-2xl font-bold text-red-600">
                {dashboardQuery.data.overdueCount}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-sm text-slate-500">Pending Reservations</p>
              <p className="mt-1 text-2xl font-bold text-amber-600">
                {dashboardQuery.data.pendingReservationsCount}
              </p>
            </div>
          </div>

          <div className="flex justify-end">
            <a
              href={libraryApi.exportCsvUrl()}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white dark:bg-slate-700"
            >
              <Download className="h-4 w-4" /> Export CSV
            </a>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-3 font-semibold text-slate-900 dark:text-white">
              Pending Reservations (Issue)
            </h2>
            <div className="space-y-2">
              {dashboardQuery.data.pendingReservations.map((res) => (
                <div
                  key={res.id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 p-3 dark:border-slate-800"
                >
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">{res.book.title}</p>
                    <p className="text-xs text-slate-500">
                      {res.user?.name} ({res.user?.email}) • Expires{' '}
                      {new Date(res.expiresAt).toLocaleString()}
                    </p>
                  </div>
                  <button
                    onClick={() =>
                      issueMutation.mutate({
                        bookId: res.bookId,
                        userId: res.userId,
                        reservationId: res.id,
                      })
                    }
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                  >
                    Issue Book
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-3 font-semibold text-slate-900 dark:text-white">Overdue & Fines</h2>
            <div className="space-y-2">
              {dashboardQuery.data.overdueIssues.map((issue) => (
                <div
                  key={issue.id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 p-3 dark:border-slate-800"
                >
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">{issue.book.title}</p>
                    <p className="text-xs text-slate-500">
                      {issue.user?.name} • Due {new Date(issue.dueDate).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => returnMutation.mutate(issue.id)}
                      className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white"
                    >
                      Mark Returned
                    </button>
                    {issue.fineAmount > 0 && !issue.finePaid && (
                      <button
                        onClick={() => payFineMutation.mutate(issue.id)}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white"
                      >
                        Mark Fine Paid
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 dark:bg-slate-900">
            <h2 className="mb-4 text-lg font-semibold text-slate-900 dark:text-white">Add Book</h2>
            <div className="space-y-3">
              <input
                placeholder="Title"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <input
                placeholder="Author"
                value={form.author}
                onChange={(e) => setForm({ ...form, author: e.target.value })}
                className="w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <input
                placeholder="ISBN"
                value={form.isbn}
                onChange={(e) => setForm({ ...form, isbn: e.target.value })}
                className="w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <input
                placeholder="Category"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <input
                placeholder="Shelf Location"
                value={form.shelfLocation}
                onChange={(e) => setForm({ ...form, shelfLocation: e.target.value })}
                className="w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <input
                type="number"
                min={1}
                placeholder="Total Copies"
                value={form.totalCopies}
                onChange={(e) => setForm({ ...form, totalCopies: Number(e.target.value) })}
                className="w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setShowAddModal(false)}
                className="rounded-lg px-4 py-2 text-sm text-slate-600"
              >
                Cancel
              </button>
              <button
                onClick={() => createBookMutation.mutate(form)}
                disabled={createBookMutation.isPending}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
