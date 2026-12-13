import type { RequestHandler } from 'msw';
import { setupServer } from 'msw/node';
import type { User } from '../api/types';

export const API_BASE = 'http://api.test';

export const jane: User = { id: 'u-1', name: 'Jane Doe', email: 'jane@example.com', role: 'user' };
export const admin: User = { id: 'a-1', name: 'Site Admin', email: 'admin@example.com', role: 'admin' };

/**
 * Builds an unsigned JWT-shaped string. The frontend only reads `exp`; the backend verifies
 * the real signature, so tests never need a genuine token.
 */
export function fakeJwt(user: User, expiresInSeconds = 3600): string {
  const encode = (value: object) =>
    btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: user.id, role: user.role, exp })}.signature`;
}

/**
 * Starts an MSW server for the current test file and tears it down afterwards.
 * Any request without a handler fails the test instead of silently reaching the network.
 * `defaultHandlers` survive resetHandlers(), so every test starts from the same baseline.
 */
export function useMockServer(...defaultHandlers: RequestHandler[]) {
  const server = setupServer(...defaultHandlers);
  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());
  return server;
}
