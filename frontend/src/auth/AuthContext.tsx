import { createContext, ReactNode, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { ApiClient, createApiClient } from '../api/client';
import type { AuthResponse, User } from '../api/types';
import { clearSession, loadSession, saveSession, Session } from './session';

interface AuthContextValue {
  user: User | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  /** Rejects with an ApiError (e.g. 401 "Invalid email or password") when sign-in fails. */
  login(email: string, password: string): Promise<void>;
  /** Rejects with an ApiError carrying field `details` when validation fails (400) or the email is taken (409). */
  register(name: string, email: string, password: string): Promise<void>;
  logout(): void;
  /** The one API client for the app: it carries the current token and signs out on a rejected token. */
  api: ApiClient;
}

const AuthContext = createContext<AuthContextValue | null>(null);

interface AuthProviderProps {
  children: ReactNode;
  /** Defaults to VITE_API_BASE_URL, or '' so the dev proxy / same origin is used. */
  baseUrl?: string;
}

export function AuthProvider({
  children,
  baseUrl = import.meta.env.VITE_API_BASE_URL ?? '',
}: AuthProviderProps) {
  const [session, setSession] = useState<Session | null>(() => loadSession());
  // The client reads the token through a ref so a token set by login() is used immediately,
  // without waiting for React to re-render.
  const tokenRef = useRef<string | null>(session?.token ?? null);

  const applySession = useCallback((next: Session | null) => {
    tokenRef.current = next?.token ?? null;
    if (next) saveSession(next);
    else clearSession();
    setSession(next);
  }, []);

  const logout = useCallback(() => applySession(null), [applySession]);

  const api = useMemo(
    () => createApiClient({ baseUrl, getToken: () => tokenRef.current, onUnauthorized: logout }),
    [baseUrl, logout],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      isAuthenticated: session !== null,
      isAdmin: session?.user.role === 'admin',
      api,
      logout,
      async login(email, password) {
        const { token, user } = await api.post<AuthResponse>('/api/auth/login', { email, password });
        applySession({ token, user });
      },
      async register(name, email, password) {
        const { token, user } = await api.post<AuthResponse>('/api/auth/register', {
          name,
          email,
          password,
        });
        applySession({ token, user });
      },
    }),
    [session, api, logout, applySession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside an <AuthProvider>');
  return context;
}
