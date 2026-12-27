import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Eye,
  KeyRound,
  LogIn,
  LogOut,
  Search,
  ShieldAlert,
  User as UserIcon,
  Users,
} from 'lucide-react';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import FormModal from '../../components/ui/FormModal';
import { useAuth, type UserRole } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../lib/api';
import {
  changeMyPassword,
  fetchMyProfile,
  fetchProfileDepartments,
  fetchPublicDirectory,
  fetchPublicProfile,
  logoutAllDevices,
  signInSession,
  updateMyProfile,
  type PublicProfile,
  type UpdateProfilePayload,
} from './api';
import AvatarUploadField from './components/AvatarUploadField';
import PublicProfileCard from './components/PublicProfileCard';

type ProfileTab = 'profile' | 'security' | 'directory';

export default function ProfilePage() {
  const { user, token, setSession, clearSession } = useAuth();
  const [activeTab, setActiveTab] = useState<ProfileTab>('profile');

  if (!user || !token) {
    return (
      <div className="mx-auto max-w-md space-y-6">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white">
            <UserIcon className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            Sign In to Campusly
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Sign in with your campus account to view and manage your profile.
          </p>
        </div>

        <SignInCard
          onSignedIn={(nextToken, nextUser) => {
            setSession(nextToken, nextUser);
          }}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white">
            <UserIcon className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            Profile &amp; Directory
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Manage your personal info, role-specific academic details, security, and browse campus
            profiles.
          </p>
        </div>

        <button
          type="button"
          onClick={clearSession}
          className="inline-flex items-center gap-2 self-start rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
        <TabButton
          active={activeTab === 'profile'}
          onClick={() => setActiveTab('profile')}
          icon={<UserIcon className="h-4 w-4" />}
          label="My Profile"
        />
        <TabButton
          active={activeTab === 'security'}
          onClick={() => setActiveTab('security')}
          icon={<KeyRound className="h-4 w-4" />}
          label="Security & Sessions"
        />
        <TabButton
          active={activeTab === 'directory'}
          onClick={() => setActiveTab('directory')}
          icon={<Users className="h-4 w-4" />}
          label="Campus Directory"
        />
      </div>

      {activeTab === 'profile' && <MyProfileSection />}
      {activeTab === 'security' && <SecuritySection />}
      {activeTab === 'directory' && <DirectorySection />}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
        active
          ? 'bg-indigo-600 text-white shadow-xs'
          : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

function SignInCard({
  onSignedIn,
}: {
  onSignedIn: (
    token: string,
    user: {
      id: string;
      name: string;
      email: string;
      role: UserRole;
      departmentId?: string | null;
      semester?: number | null;
      section?: string | null;
    },
  ) => void;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loginMutation = useMutation({
    mutationFn: signInSession,
    onSuccess: (res) => {
      setError(null);
      onSignedIn(res.accessToken, res.user);
    },
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    loginMutation.mutate({ email: email.trim(), password });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900"
    >
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      )}

      <div>
        <p className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
          Quick-fill seeded account email:
        </p>
        <div className="flex flex-wrap gap-1.5">
          {[
            { label: 'Admin', email: 'admin@campusly.local' },
            { label: 'Teacher', email: 'anita.sharma@campusly.local' },
            { label: 'Student', email: 'aarav.patel@campusly.local' },
            { label: 'Librarian', email: 'librarian@campusly.local' },
            { label: 'Warden', email: 'warden@campusly.local' },
            { label: 'Canteen', email: 'canteen@campusly.local' },
            { label: 'Placement', email: 'placement@campusly.local' },
            { label: 'Alumni', email: 'rohan.kapoor@campusly.local' },
            { label: 'Counsellor', email: 'counsellor@campusly.local' },
          ].map((preset) => (
            <button
              key={preset.email}
              type="button"
              onClick={() => setEmail(preset.email)}
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
          Email
        </span>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@campusly.local"
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
        />
      </label>

      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
          Password
        </span>
        <input
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Enter your password"
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
        />
      </label>

      <button
        type="submit"
        disabled={loginMutation.isPending}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
      >
        <LogIn className="h-4 w-4" />
        {loginMutation.isPending ? 'Signing in...' : 'Sign In'}
      </button>
    </form>
  );
}

function MyProfileSection() {
  const { token, setSession } = useAuth();
  const queryClient = useQueryClient();

  const profileQuery = useQuery({
    queryKey: ['users', 'me'],
    queryFn: fetchMyProfile,
  });

  const departmentsQuery = useQuery({
    queryKey: ['users', 'departments'],
    queryFn: fetchProfileDepartments,
  });

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [enrollmentNumber, setEnrollmentNumber] = useState('');
  const [year, setYear] = useState('');
  const [semester, setSemester] = useState('');
  const [section, setSection] = useState('');
  const [designation, setDesignation] = useState('');
  const [employeeId, setEmployeeId] = useState('');

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );
  const [previewProfile, setPreviewProfile] = useState<PublicProfile | null>(null);

  useEffect(() => {
    const p = profileQuery.data;
    if (!p) return;
    setName(p.name ?? '');
    setPhone(p.phone ?? '');
    setBio(p.bio ?? '');
    setAvatarUrl(p.avatarUrl ?? '');
    setDepartmentId(p.departmentId ?? '');
    setEnrollmentNumber(p.enrollmentNumber ?? p.rollNumber ?? '');
    setYear(p.year ? String(p.year) : '');
    setSemester(p.semester ? String(p.semester) : '');
    setSection(p.section ?? '');
    setDesignation(p.designation ?? '');
    setEmployeeId(p.employeeId ?? '');
  }, [profileQuery.data]);

  const updateMutation = useMutation({
    mutationFn: updateMyProfile,
    onSuccess: (updated) => {
      setFeedback({ type: 'success', message: 'Profile saved successfully.' });
      void queryClient.invalidateQueries({ queryKey: ['users', 'me'] });
      void queryClient.invalidateQueries({ queryKey: ['users', 'public'] });
      if (token) {
        setSession(token, {
          id: updated.id,
          name: updated.name,
          email: updated.email,
          role: updated.role,
          departmentId: updated.departmentId,
          semester: updated.semester,
          section: updated.section,
        });
      }
    },
    onError: (err) => {
      setFeedback({ type: 'error', message: extractApiErrorMessage(err) });
    },
  });

  const previewMutation = useMutation({
    mutationFn: fetchPublicProfile,
    onSuccess: (card) => setPreviewProfile(card),
  });

  if (profileQuery.isLoading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
        Loading profile...
      </div>
    );
  }

  if (profileQuery.isError || !profileQuery.data) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
        {extractApiErrorMessage(profileQuery.error, 'Unable to load your profile.')}
      </div>
    );
  }

  const profile = profileQuery.data;
  const isStudent = profile.role === 'STUDENT';
  const isTeacherOrAdmin = profile.role === 'TEACHER' || profile.role === 'ADMIN';

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const payload: UpdateProfilePayload = {
      name: name.trim(),
      phone: phone.trim() || null,
      bio: bio.trim() || null,
      avatarUrl: avatarUrl.trim() || null,
      departmentId: departmentId || null,
    };

    if (isStudent || profile.role === 'ADMIN') {
      payload.enrollmentNumber = enrollmentNumber.trim() || null;
      payload.year = year ? Number(year) : null;
      payload.semester = semester ? Number(semester) : null;
      payload.section = section.trim().toUpperCase() || null;
    }

    if (isTeacherOrAdmin) {
      payload.designation = designation.trim() || null;
      payload.employeeId = employeeId.trim() || null;
    }

    updateMutation.mutate(payload);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
            {profile.role}
          </p>
          <h2 className="mt-0.5 text-xl font-bold text-slate-900 dark:text-white">
            {profile.name}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">{profile.email}</p>
        </div>

        <button
          type="button"
          onClick={() => previewMutation.mutate(profile.id)}
          className="inline-flex items-center gap-2 self-start rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Eye className="h-4 w-4" />
          Preview Public Card
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
      >
        {feedback && (
          <div
            className={`rounded-xl border px-4 py-3 text-sm ${
              feedback.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300'
            }`}
          >
            {feedback.message}
          </div>
        )}

        <div>
          <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">Avatar</h3>
          <AvatarUploadField
            name={name || profile.name}
            value={avatarUrl}
            onChange={setAvatarUrl}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label>
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Full Name
            </span>
            <input
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </label>

          <label>
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Phone
            </span>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98000 00000"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </label>

          <label className="sm:col-span-2">
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Department
            </span>
            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">Unassigned</option>
              {(departmentsQuery.data ?? []).map((dept) => (
                <option key={dept.id} value={dept.id}>
                  {dept.code} — {dept.name}
                </option>
              ))}
            </select>
          </label>

          <label className="sm:col-span-2">
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Bio
            </span>
            <textarea
              rows={3}
              maxLength={500}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tell classmates and faculty a bit about yourself..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </label>
        </div>

        {(isStudent || profile.role === 'ADMIN') && (
          <div className="space-y-3 border-t border-slate-200 pt-5 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Student Academic Details
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <label className="sm:col-span-2">
                <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Enrollment Number
                </span>
                <input
                  value={enrollmentNumber}
                  onChange={(e) => setEnrollmentNumber(e.target.value)}
                  placeholder="ENR2023CSE001"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </label>

              <label>
                <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Year
                </span>
                <input
                  type="number"
                  min={1}
                  max={8}
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  placeholder="3"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </label>

              <label>
                <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Semester
                </span>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={semester}
                  onChange={(e) => setSemester(e.target.value)}
                  placeholder="5"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </label>

              <label>
                <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Section
                </span>
                <input
                  maxLength={10}
                  value={section}
                  onChange={(e) => setSection(e.target.value)}
                  placeholder="A"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm uppercase dark:border-slate-700 dark:bg-slate-800"
                />
              </label>
            </div>
          </div>
        )}

        {isTeacherOrAdmin && (
          <div className="space-y-3 border-t border-slate-200 pt-5 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Faculty / Staff Details
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label>
                <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Designation
                </span>
                <input
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  placeholder="Associate Professor"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </label>

              <label>
                <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Employee ID
                </span>
                <input
                  value={employeeId}
                  onChange={(e) => setEmployeeId(e.target.value)}
                  placeholder="EMP-CSE-101"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </label>
            </div>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={updateMutation.isPending}
            className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {updateMutation.isPending ? 'Saving...' : 'Save Profile'}
          </button>
        </div>
      </form>

      <FormModal
        open={Boolean(previewProfile)}
        title="Public Profile Preview"
        subtitle="Other campus members only see these non-sensitive fields."
        onClose={() => setPreviewProfile(null)}
      >
        {previewProfile && <PublicProfileCard profile={previewProfile} />}
      </FormModal>
    </div>
  );
}

function SecuritySection() {
  const { clearSession } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );
  const [confirmLogoutAllOpen, setConfirmLogoutAllOpen] = useState(false);

  const changePwdMutation = useMutation({
    mutationFn: changeMyPassword,
    onSuccess: () => {
      setFeedback({ type: 'success', message: 'Password updated successfully.' });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    },
    onError: (err) => setFeedback({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const logoutAllMutation = useMutation({
    mutationFn: logoutAllDevices,
    onSuccess: () => {
      setConfirmLogoutAllOpen(false);
      clearSession();
    },
  });

  const handlePasswordSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (newPassword !== confirmPassword) {
      setFeedback({ type: 'error', message: 'New password and confirmation do not match.' });
      return;
    }
    changePwdMutation.mutate({ currentPassword, newPassword });
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <form
        onSubmit={handlePasswordSubmit}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
      >
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">Change Password</h2>

        {feedback && (
          <div
            className={`rounded-xl border px-3.5 py-2.5 text-sm ${
              feedback.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300'
            }`}
          >
            {feedback.message}
          </div>
        )}

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Current Password
          </span>
          <input
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            New Password
          </span>
          <input
            type="password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Confirm New Password
          </span>
          <input
            type="password"
            required
            minLength={8}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
        </label>

        <button
          type="submit"
          disabled={changePwdMutation.isPending}
          className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {changePwdMutation.isPending ? 'Updating...' : 'Update Password'}
        </button>
      </form>

      <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400">
            <ShieldAlert className="h-5 w-5" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Active Sessions
            </h2>
          </div>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Log out from all browsers and mobile devices immediately. This increments your account
            token version and clears your local session.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setConfirmLogoutAllOpen(true)}
          className="mt-6 inline-flex items-center justify-center gap-2 self-start rounded-xl border border-rose-300 bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70"
        >
          <LogOut className="h-4 w-4" />
          Logout From All Devices
        </button>
      </div>

      <ConfirmDialog
        open={confirmLogoutAllOpen}
        title="Logout from all devices?"
        description="All existing sessions on every device will be revoked, and you will be signed out here."
        confirmLabel="Logout Everywhere"
        isLoading={logoutAllMutation.isPending}
        errorMessage={
          logoutAllMutation.isError ? extractApiErrorMessage(logoutAllMutation.error) : null
        }
        onConfirm={() => logoutAllMutation.mutate()}
        onCancel={() => setConfirmLogoutAllOpen(false)}
      />
    </div>
  );
}

function DirectorySection() {
  const [search, setSearch] = useState('');
  const [role, setRole] = useState<UserRole | ''>('');
  const [page, setPage] = useState(1);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  const directoryQuery = useQuery({
    queryKey: ['users', 'public', { search, role, page }],
    queryFn: () =>
      fetchPublicDirectory({
        ...(search.trim() ? { search: search.trim() } : {}),
        ...(role ? { role } : {}),
        page,
        limit: 9,
      }),
  });

  const selectedProfileQuery = useQuery({
    queryKey: ['users', 'public', 'detail', selectedUserId],
    queryFn: () => fetchPublicProfile(selectedUserId!),
    enabled: Boolean(selectedUserId),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by name, department, or designation..."
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
        </div>

        <select
          value={role}
          onChange={(e) => {
            setRole(e.target.value as UserRole | '');
            setPage(1);
          }}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="">All Roles</option>
          <option value="STUDENT">Students</option>
          <option value="TEACHER">Teachers</option>
          <option value="ADMIN">Admins</option>
        </select>
      </div>

      {directoryQuery.isLoading ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">Loading campus directory...</p>
      ) : (directoryQuery.data?.items.length ?? 0) === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          No matching campus profiles found.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {directoryQuery.data!.items.map((item) => (
              <PublicProfileCard
                key={item.id}
                profile={item}
                onClick={() => setSelectedUserId(item.id)}
              />
            ))}
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>
              Page {directoryQuery.data!.pagination.page} of{' '}
              {directoryQuery.data!.pagination.totalPages} ({directoryQuery.data!.pagination.total}{' '}
              members)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium text-slate-700 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200"
              >
                Prev
              </button>
              <button
                type="button"
                disabled={page >= directoryQuery.data!.pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium text-slate-700 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200"
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}

      <FormModal
        open={Boolean(selectedUserId)}
        title="Public Profile"
        subtitle="Non-sensitive campus directory card"
        onClose={() => setSelectedUserId(null)}
      >
        {selectedProfileQuery.isLoading ? (
          <p className="text-sm text-slate-500">Loading...</p>
        ) : selectedProfileQuery.data ? (
          <PublicProfileCard profile={selectedProfileQuery.data} />
        ) : null}
      </FormModal>
    </div>
  );
}
