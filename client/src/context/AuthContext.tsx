import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { AUTH_TOKEN_KEY, AUTH_USER_KEY } from '../lib/api';
import { clearOfflineCaches } from '../lib/offlineQueue';

export type UserRole =
  | 'STUDENT'
  | 'TEACHER'
  | 'ADMIN'
  | 'CANTEEN_STAFF'
  | 'LIBRARIAN'
  | 'WARDEN'
  | 'PLACEMENT_OFFICER'
  | 'ALUMNI'
  | 'COUNSELLOR';

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  departmentId?: string | null;
  semester?: number | null;
  section?: string | null;
}

interface AuthContextValue {
  user: CurrentUser | null;
  token: string | null;
  setSession: (token: string, user: CurrentUser) => void;
  clearSession: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function readStoredUser(): CurrentUser | null {
  try {
    const raw = localStorage.getItem(AUTH_USER_KEY);
    return raw ? (JSON.parse(raw) as CurrentUser) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(AUTH_TOKEN_KEY));
  const [user, setUser] = useState<CurrentUser | null>(() => readStoredUser());

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      setSession: (nextToken, nextUser) => {
        localStorage.setItem(AUTH_TOKEN_KEY, nextToken);
        localStorage.setItem(AUTH_USER_KEY, JSON.stringify(nextUser));
        setToken(nextToken);
        setUser(nextUser);
      },
      clearSession: () => {
        localStorage.removeItem(AUTH_TOKEN_KEY);
        localStorage.removeItem(AUTH_USER_KEY);
        void clearOfflineCaches();
        setToken(null);
        setUser(null);
      },
    }),
    [token, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
