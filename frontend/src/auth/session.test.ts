import type { User } from '../api/types';
import { clearSession, loadSession, saveSession, SESSION_STORAGE_KEY } from './session';

const user: User = { id: 'u-1', name: 'Jane Doe', email: 'jane@example.com', role: 'user' };

/** Builds an unsigned JWT-shaped string; the client only reads `exp`, the server verifies the signature. */
function fakeJwt(expiresInSeconds: number): string {
  const encode = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: user.id, role: user.role, exp })}.signature`;
}

beforeEach(() => localStorage.clear());

describe('session storage', () => {
  it('returns null when nothing has been stored', () => {
    expect(loadSession()).toBeNull();
  });

  it('round-trips the token and user through localStorage', () => {
    const token = fakeJwt(3600);

    saveSession({ token, user });

    expect(loadSession()).toEqual({ token, user });
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).not.toBeNull();
  });

  it('clearSession removes the stored session', () => {
    saveSession({ token: fakeJwt(3600), user });

    clearSession();

    expect(loadSession()).toBeNull();
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
  });

  it('discards and clears an expired token so the app never starts "logged in" with a dead session', () => {
    saveSession({ token: fakeJwt(-60), user });

    expect(loadSession()).toBeNull();
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
  });

  it('discards a stored value that is not valid JSON', () => {
    localStorage.setItem(SESSION_STORAGE_KEY, '{not json');

    expect(loadSession()).toBeNull();
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
  });

  it.each([
    ['a missing user', { token: 'x' }],
    ['a user without a role', { token: 'x', user: { id: 'u-1' } }],
    ['an unknown role', { token: 'x', user: { ...user, role: 'root' } }],
    ['a non-JWT token', { token: 'not-a-jwt', user }],
  ])('discards a stored session with %s', (_label, stored) => {
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(stored));

    expect(loadSession()).toBeNull();
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
  });
});
