import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AUTH_TOKEN_KEY, AUTH_USER_KEY } from '../lib/api';
import { clearOfflineCaches } from '../lib/offlineQueue';

export type UserRole =
  | 'STUDENT'
  | 'TEACHER'
  | 'MODERATOR'
  | 'ADMIN'
  | 'CANTEEN_STAFF'
  | 'LIBRARIAN'
  | 'WARDEN'
  | 'PLACEMENT_OFFICER'
  | 'ALUMNI'
  | 'COUNSELLOR'
  | 'SECURITY'
  | 'SPORTS_STAFF'
  | 'DOCTOR'
  | 'TRANSPORT_MANAGER'
  | 'BUS_DRIVER';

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
  const queryClient = useQueryClient();
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(AUTH_TOKEN_KEY));
  const [user, setUser] = useState<CurrentUser | null>(() => readStoredUser());

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      setSession: (nextToken, nextUser) => {
        localStorage.setItem(AUTH_TOKEN_KEY, nextToken);
        localStorage.setItem(AUTH_USER_KEY, JSON.stringify(nextUser));
        queryClient.clear();
        setToken(nextToken);
        setUser(nextUser);
      },
      clearSession: () => {
        localStorage.removeItem(AUTH_TOKEN_KEY);
        localStorage.removeItem(AUTH_USER_KEY);
        void clearOfflineCaches();
        queryClient.clear();
        setToken(null);
        setUser(null);
      },
    }),
    [token, user, queryClient],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
