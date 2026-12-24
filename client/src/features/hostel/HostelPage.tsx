import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BedDouble, Building2, ClipboardList, MessageSquareWarning, Utensils } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { hostelApi } from './hostel.api';

export default function HostelPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isWarden = user?.role === 'WARDEN' || user?.role === 'ADMIN';

  const [tab, setTab] = useState<'my-hostel' | 'complaints' | 'outpasses' | 'dashboard'>(
    'my-hostel',
  );
  const [complaintForm, setComplaintForm] = useState({
    category: 'ELECTRICITY',
    priority: 'MEDIUM',
    title: '',
    description: '',
  });
  const [outpassForm, setOutpassForm] = useState({ fromDate: '', toDate: '', reason: '' });

  const myHostelQuery = useQuery({ queryKey: ['hostel-my'], queryFn: hostelApi.getMyHostel });
  const complaintsQuery = useQuery({
    queryKey: ['hostel-complaints'],
    queryFn: hostelApi.listComplaints,
  });
  const outpassesQuery = useQuery({
    queryKey: ['hostel-outpasses'],
    queryFn: hostelApi.listOutpasses,
  });
  const dashboardQuery = useQuery({
    queryKey: ['hostel-dashboard'],
    queryFn: hostelApi.getDashboard,
    enabled: tab === 'dashboard' && isWarden,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['hostel-my'] });
    void queryClient.invalidateQueries({ queryKey: ['hostel-complaints'] });
    void queryClient.invalidateQueries({ queryKey: ['hostel-outpasses'] });
    void queryClient.invalidateQueries({ queryKey: ['hostel-dashboard'] });
  };

  const createComplaint = useMutation({
    mutationFn: hostelApi.createComplaint,
    onSuccess: () => {
      setComplaintForm({ category: 'ELECTRICITY', priority: 'MEDIUM', title: '', description: '' });
      invalidate();
    },
  });

  const updateComplaintStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      hostelApi.updateComplaintStatus(id, status),
    onSuccess: invalidate,
  });

  const createOutpass = useMutation({
    mutationFn: hostelApi.createOutpass,
    onSuccess: () => {
      setOutpassForm({ fromDate: '', toDate: '', reason: '' });
      invalidate();
    },
  });

  const reviewOutpass = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'APPROVED' | 'REJECTED' }) =>
      hostelApi.reviewOutpass(id, status),
    onSuccess: invalidate,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Hostel</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Room details, mess menu, complaints, and outpasses
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setTab('my-hostel')}
            className={`rounded-lg px-3 py-2 text-sm font-medium ${tab === 'my-hostel' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}
          >
            My Hostel
          </button>
          <button
            onClick={() => setTab('complaints')}
            className={`rounded-lg px-3 py-2 text-sm font-medium ${tab === 'complaints' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}
          >
            Complaints
          </button>
          <button
            onClick={() => setTab('outpasses')}
            className={`rounded-lg px-3 py-2 text-sm font-medium ${tab === 'outpasses' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}
          >
            Outpasses
          </button>
          {isWarden && (
            <button
              onClick={() => setTab('dashboard')}
              className={`rounded-lg px-3 py-2 text-sm font-medium ${tab === 'dashboard' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}
            >
              Warden Dashboard
            </button>
          )}
        </div>
      </div>

      {tab === 'my-hostel' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400">
              <Building2 className="h-5 w-5" />
              <h2 className="font-semibold text-slate-900 dark:text-white">Room Allocation</h2>
            </div>
            {myHostelQuery.data?.allocation ? (
              <div className="mt-4 space-y-2 text-sm text-slate-700 dark:text-slate-300">
                <p>
                  <span className="font-medium">Hostel:</span>{' '}
                  {myHostelQuery.data.allocation.hostel.name} (
                  {myHostelQuery.data.allocation.hostel.type})
                </p>
                <p>
                  <span className="font-medium">Room:</span>{' '}
                  {myHostelQuery.data.allocation.room.roomNumber} (
                  {myHostelQuery.data.allocation.room.type})
                </p>
                {myHostelQuery.data.allocation.bed && (
                  <p>
                    <span className="font-medium">Bed:</span>{' '}
                    {myHostelQuery.data.allocation.bed.bedNumber}
                  </p>
                )}
                {myHostelQuery.data.roommates?.length > 0 && (
                  <div className="pt-2">
                    <p className="font-medium">Roommates:</p>
                    <ul className="mt-1 list-disc pl-5 text-xs text-slate-500">
                      {myHostelQuery.data.roommates.map(
                        (r: { id: string; name: string; rollNumber?: string }) => (
                          <li key={r.id}>
                            {r.name} {r.rollNumber ? `(${r.rollNumber})` : ''}
                          </li>
                        ),
                      )}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <p className="mt-4 text-sm text-slate-500">No active room allocation.</p>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400">
              <Utensils className="h-5 w-5" />
              <h2 className="font-semibold text-slate-900 dark:text-white">Weekly Mess Menu</h2>
            </div>
            <div className="mt-4 space-y-2">
              {myHostelQuery.data?.messMenu?.map(
                (m: {
                  id: string;
                  dayOfWeek: string;
                  breakfast: string;
                  lunch: string;
                  dinner: string;
                }) => (
                  <div
                    key={m.id}
                    className="rounded-lg border border-slate-100 p-2.5 text-xs dark:border-slate-800"
                  >
                    <p className="font-semibold text-slate-900 dark:text-white">{m.dayOfWeek}</p>
                    <p className="text-slate-500">
                      B: {m.breakfast} | L: {m.lunch} | D: {m.dinner}
                    </p>
                  </div>
                ),
              )}
              {!myHostelQuery.data?.messMenu?.length && (
                <p className="text-sm text-slate-500">No mess menu published yet.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'complaints' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-3 flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
              <MessageSquareWarning className="h-4 w-4 text-amber-500" /> Raise Maintenance
              Complaint
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <select
                value={complaintForm.category}
                onChange={(e) => setComplaintForm({ ...complaintForm, category: e.target.value })}
                className="rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="ELECTRICITY">Electricity</option>
                <option value="WATER">Water</option>
                <option value="CLEANING">Cleaning</option>
                <option value="WIFI">Wi-Fi</option>
                <option value="OTHER">Other</option>
              </select>
              <select
                value={complaintForm.priority}
                onChange={(e) => setComplaintForm({ ...complaintForm, priority: e.target.value })}
                className="rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
              </select>
              <input
                placeholder="Title"
                value={complaintForm.title}
                onChange={(e) => setComplaintForm({ ...complaintForm, title: e.target.value })}
                className="rounded-lg border px-3 py-2 text-sm sm:col-span-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <textarea
                placeholder="Describe the issue..."
                value={complaintForm.description}
                onChange={(e) =>
                  setComplaintForm({ ...complaintForm, description: e.target.value })
                }
                className="rounded-lg border px-3 py-2 text-sm sm:col-span-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <button
              onClick={() => createComplaint.mutate(complaintForm)}
              disabled={createComplaint.isPending}
              className="mt-3 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white"
            >
              Submit Complaint
            </button>
          </div>

          <div className="space-y-3">
            {complaintsQuery.data?.map(
              (c: {
                id: string;
                title: string;
                category: string;
                priority: string;
                status: string;
                description: string;
              }) => (
                <div
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">{c.title}</p>
                    <p className="text-xs text-slate-500">
                      {c.category} • {c.priority} • {c.status}
                    </p>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                      {c.description}
                    </p>
                  </div>
                  {isWarden && c.status !== 'RESOLVED' && (
                    <button
                      onClick={() => updateComplaintStatus.mutate({ id: c.id, status: 'RESOLVED' })}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white"
                    >
                      Mark Resolved
                    </button>
                  )}
                </div>
              ),
            )}
          </div>
        </div>
      )}

      {tab === 'outpasses' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-3 flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
              <ClipboardList className="h-4 w-4 text-indigo-500" /> Apply for Leave / Outpass
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="datetime-local"
                value={outpassForm.fromDate}
                onChange={(e) => setOutpassForm({ ...outpassForm, fromDate: e.target.value })}
                className="rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <input
                type="datetime-local"
                value={outpassForm.toDate}
                onChange={(e) => setOutpassForm({ ...outpassForm, toDate: e.target.value })}
                className="rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <input
                placeholder="Reason"
                value={outpassForm.reason}
                onChange={(e) => setOutpassForm({ ...outpassForm, reason: e.target.value })}
                className="rounded-lg border px-3 py-2 text-sm sm:col-span-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <button
              onClick={() => createOutpass.mutate(outpassForm)}
              disabled={createOutpass.isPending}
              className="mt-3 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white"
            >
              Apply
            </button>
          </div>

          <div className="space-y-3">
            {outpassesQuery.data?.map(
              (o: {
                id: string;
                reason: string;
                status: string;
                fromDate: string;
                toDate: string;
                student?: { name: string };
              }) => (
                <div
                  key={o.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">{o.reason}</p>
                    <p className="text-xs text-slate-500">
                      {o.student?.name ? `${o.student.name} • ` : ''}
                      {new Date(o.fromDate).toLocaleDateString()} →{' '}
                      {new Date(o.toDate).toLocaleDateString()} • {o.status}
                    </p>
                  </div>
                  {isWarden && o.status === 'PENDING' && (
                    <div className="flex gap-2">
                      <button
                        onClick={() => reviewOutpass.mutate({ id: o.id, status: 'APPROVED' })}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white"
                      >
                        Approve
                      </button>
                      <button
                        onClick={() => reviewOutpass.mutate({ id: o.id, status: 'REJECTED' })}
                        className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ),
            )}
          </div>
        </div>
      )}

      {tab === 'dashboard' && isWarden && dashboardQuery.data && (
        <div className="grid gap-4 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-sm text-slate-500">Occupancy</p>
            <p className="mt-1 flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white">
              <BedDouble className="h-5 w-5 text-indigo-500" /> {dashboardQuery.data.occupancyRate}%
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-sm text-slate-500">Vacant Beds</p>
            <p className="mt-1 text-2xl font-bold text-emerald-600">
              {dashboardQuery.data.vacantBeds}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-sm text-slate-500">Open Complaints</p>
            <p className="mt-1 text-2xl font-bold text-amber-600">
              {dashboardQuery.data.openComplaints}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-sm text-slate-500">Pending Outpasses</p>
            <p className="mt-1 text-2xl font-bold text-indigo-600">
              {dashboardQuery.data.pendingOutpasses}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
