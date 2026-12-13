import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import { ApiError } from '../api/client';
import { admin, API_BASE, fakeJwt, jane, useMockServer } from '../test/helpers';
import { AuthProvider, useAuth } from './AuthContext';
import { loadSession, saveSession, SESSION_STORAGE_KEY } from './session';

const server = useMockServer();

const wrapper = ({ children }: { children: ReactNode }) => (
  <AuthProvider baseUrl={API_BASE}>{children}</AuthProvider>
);

const renderAuth = () => renderHook(() => useAuth(), { wrapper });

beforeEach(() => localStorage.clear());

describe('AuthProvider: starting state', () => {
  it('starts signed out when nothing is stored', () => {
    const { result } = renderAuth();

    expect(result.current).toMatchObject({ user: null, isAuthenticated: false, isAdmin: false });
  });

  it('restores a valid stored session on load', () => {
    saveSession({ token: fakeJwt(jane), user: jane });

    const { result } = renderAuth();

    expect(result.current).toMatchObject({ user: jane, isAuthenticated: true, isAdmin: false });
  });

  it('starts signed out when the stored session has expired', () => {
    saveSession({ token: fakeJwt(jane, -60), user: jane });

    const { result } = renderAuth();

    expect(result.current.isAuthenticated).toBe(false);
  });

  it('reports admins as admins', () => {
    saveSession({ token: fakeJwt(admin), user: admin });

    const { result } = renderAuth();

    expect(result.current).toMatchObject({ isAuthenticated: true, isAdmin: true });
  });

  it('refuses to be used outside an AuthProvider with a helpful message', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined); // React logs the thrown error
    expect(() => renderHook(() => useAuth())).toThrow(/AuthProvider/);
    vi.restoreAllMocks();
  });
});

describe('AuthProvider: login', () => {
  it('signs in with the backend, exposes the user and persists the session', async () => {
    const token = fakeJwt(jane);
    let sent: unknown;
    server.use(
      http.post(`${API_BASE}/api/auth/login`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ token, user: jane });
      }),
    );
    const { result } = renderAuth();

    await act(() => result.current.login('jane@example.com', 'S3cret-pass'));

    expect(sent).toEqual({ email: 'jane@example.com', password: 'S3cret-pass' });
    expect(result.current).toMatchObject({ user: jane, isAuthenticated: true });
    expect(loadSession()).toEqual({ token, user: jane });
  });

  it('rejects with the backend error and stays signed out when the credentials are wrong', async () => {
    server.use(
      http.post(`${API_BASE}/api/auth/login`, () =>
        HttpResponse.json({ error: 'Invalid email or password' }, { status: 401 }),
      ),
    );
    const { result } = renderAuth();

    const attempt = act(() => result.current.login('jane@example.com', 'wrong'));

    await expect(attempt).rejects.toBeInstanceOf(ApiError);
    await expect(attempt).rejects.toMatchObject({ status: 401, message: 'Invalid email or password' });
    expect(result.current.isAuthenticated).toBe(false);
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
  });
});

describe('AuthProvider: register', () => {
  it('creates the account, signs in and persists the session', async () => {
    const token = fakeJwt(jane);
    let sent: unknown;
    server.use(
      http.post(`${API_BASE}/api/auth/register`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ token, user: jane }, { status: 201 });
      }),
    );
    const { result } = renderAuth();

    await act(() => result.current.register('Jane Doe', 'jane@example.com', 'S3cret-pass'));

    expect(sent).toEqual({ name: 'Jane Doe', email: 'jane@example.com', password: 'S3cret-pass' });
    expect(result.current).toMatchObject({ user: jane, isAuthenticated: true });
    expect(loadSession()).toEqual({ token, user: jane });
  });

  it('surfaces field-level validation errors from the backend', async () => {
    server.use(
      http.post(`${API_BASE}/api/auth/register`, () =>
        HttpResponse.json(
          { error: 'Invalid input', details: { email: 'Must be a valid email address' } },
          { status: 400 },
        ),
      ),
    );
    const { result } = renderAuth();

    await expect(act(() => result.current.register('Jane', 'nope', 'S3cret-pass'))).rejects.toMatchObject({
      status: 400,
      details: { email: 'Must be a valid email address' },
    });
    expect(result.current.isAuthenticated).toBe(false);
  });
});

describe('AuthProvider: logout and the shared API client', () => {
  it('logout clears the user and the stored session', () => {
    saveSession({ token: fakeJwt(jane), user: jane });
    const { result } = renderAuth();

    act(() => result.current.logout());

    expect(result.current).toMatchObject({ user: null, isAuthenticated: false });
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
  });

  it('exposes an API client that sends the signed-in user’s token', async () => {
    const token = fakeJwt(jane);
    saveSession({ token, user: jane });
    let header: string | null = null;
    server.use(
      http.get(`${API_BASE}/api/bookings/me`, ({ request }) => {
        header = request.headers.get('authorization');
        return HttpResponse.json([]);
      }),
    );
    const { result } = renderAuth();

    await result.current.api.get('/api/bookings/me');

    expect(header).toBe(`Bearer ${token}`);
  });

  it('signs the user out automatically when the backend rejects their token with 401', async () => {
    saveSession({ token: fakeJwt(jane), user: jane });
    server.use(
      http.get(`${API_BASE}/api/bookings/me`, () =>
        HttpResponse.json({ error: 'Invalid or expired token' }, { status: 401 }),
      ),
    );
    const { result } = renderAuth();

    await act(() => result.current.api.get('/api/bookings/me').catch(() => undefined));

    await waitFor(() => expect(result.current.isAuthenticated).toBe(false));
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
  });

  it('uses the new token for requests made right after logging in', async () => {
    const token = fakeJwt(jane);
    let header: string | null = null;
    server.use(
      http.post(`${API_BASE}/api/auth/login`, () => HttpResponse.json({ token, user: jane })),
      http.get(`${API_BASE}/api/events`, ({ request }) => {
        header = request.headers.get('authorization');
        return HttpResponse.json([]);
      }),
    );
    const { result } = renderAuth();

    await act(() => result.current.login('jane@example.com', 'S3cret-pass'));
    await result.current.api.get('/api/events');

    expect(header).toBe(`Bearer ${token}`);
  });
});
