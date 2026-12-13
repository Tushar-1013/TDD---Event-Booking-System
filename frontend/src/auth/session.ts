import type { Role, User } from '../api/types';

export const SESSION_STORAGE_KEY = 'evently.session';

export interface Session {
  token: string;
  user: User;
}

const ROLES: Role[] = ['user', 'admin'];

const isUser = (value: unknown): value is User => {
  const user = value as Partial<User> | null;
  return (
    typeof user?.id === 'string' &&
    typeof user.name === 'string' &&
    typeof user.email === 'string' &&
    ROLES.includes(user.role as Role)
  );
};

/**
 * Reads the `exp` claim (seconds since the epoch) from a JWT. This is a UX check only: the
 * signature is verified by the server on every request, never trusted here.
 */
function readExpiry(token: string): number | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')));
    return typeof payload.exp === 'number' ? payload.exp : null;
  } catch {
    return null;
  }
}

export function saveSession(session: Session): void {
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
}

export function clearSession(): void {
  localStorage.removeItem(SESSION_STORAGE_KEY);
}

/**
 * Returns the stored session, or null when there is none or it cannot be trusted
 * (corrupt, malformed or expired). Unusable data is removed so it is not re-read.
 */
export function loadSession(): Session | null {
  const raw = localStorage.getItem(SESSION_STORAGE_KEY);
  if (raw === null) return null;

  try {
    const stored = JSON.parse(raw) as Partial<Session> | null;
    if (typeof stored?.token === 'string' && isUser(stored.user)) {
      const expiry = readExpiry(stored.token);
      if (expiry !== null && expiry * 1000 > Date.now()) {
        return { token: stored.token, user: stored.user };
      }
    }
  } catch {
    // fall through: unreadable data is treated like an invalid session
  }
  clearSession();
  return null;
}
