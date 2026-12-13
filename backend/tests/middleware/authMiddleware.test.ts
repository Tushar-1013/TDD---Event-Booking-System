import express from 'express';
import request from 'supertest';
import { errorHandler } from '../../src/middleware/errorHandler';
import { authenticate } from '../../src/middleware/authenticate';
import { requireRole } from '../../src/middleware/requireRole';
import { JwtTokenService } from '../../src/security/tokenService';

const SECRET = 'middleware-test-secret-with-32-or-more-chars';
const tokens = new JwtTokenService(SECRET, 3600);

/** Throwaway app with probe routes so the middleware is tested in isolation. */
function buildProbeApp() {
  const app = express();
  app.get('/protected', authenticate(tokens), (req, res) => {
    res.json({ user: req.user });
  });
  app.get('/admin-only', authenticate(tokens), requireRole('admin'), (_req, res) => {
    res.json({ ok: true });
  });
  app.get('/role-without-authenticate', requireRole('admin'), (_req, res) => {
    res.json({ ok: true });
  });
  app.use(errorHandler);
  return app;
}

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const userToken = () => tokens.sign({ userId: 'u-1', role: 'user' });
const adminToken = () => tokens.sign({ userId: 'a-1', role: 'admin' });

describe('authenticate', () => {
  const app = buildProbeApp();

  it('rejects a request without an Authorization header (401)', async () => {
    const res = await request(app).get('/protected');

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'Authentication required' });
  });

  it('rejects a non-Bearer scheme (401)', async () => {
    const res = await request(app).get('/protected').set('Authorization', `Basic ${userToken()}`);

    expect(res.status).toBe(401);
  });

  it('rejects "Bearer" with no token (401)', async () => {
    const res = await request(app).get('/protected').set('Authorization', 'Bearer ');

    expect(res.status).toBe(401);
  });

  it('rejects a tampered token (401)', async () => {
    const token = userToken();
    const res = await request(app).get('/protected').set(bearer(token.slice(0, -3) + 'abc'));

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'Invalid or expired token' });
  });

  it('rejects an expired token (401)', async () => {
    const expired = new JwtTokenService(SECRET, -10).sign({ userId: 'u-1', role: 'user' });
    const res = await request(app).get('/protected').set(bearer(expired));

    expect(res.status).toBe(401);
  });

  it('lets a valid token through and exposes the identity as req.user', async () => {
    const res = await request(app).get('/protected').set(bearer(userToken()));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ user: { userId: 'u-1', role: 'user' } });
  });

  it('treats the Bearer scheme case-insensitively (RFC 7235)', async () => {
    const res = await request(app).get('/protected').set('Authorization', `bearer ${userToken()}`);

    expect(res.status).toBe(200);
  });
});

describe('requireRole', () => {
  const app = buildProbeApp();

  it('allows a user with the required role', async () => {
    const res = await request(app).get('/admin-only').set(bearer(adminToken()));

    expect(res.status).toBe(200);
  });

  it('rejects an authenticated user with a different role (403)', async () => {
    const res = await request(app).get('/admin-only').set(bearer(userToken()));

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: 'You do not have permission to perform this action' });
  });

  it('rejects an anonymous request before the role is even checked (401)', async () => {
    const res = await request(app).get('/admin-only');

    expect(res.status).toBe(401);
  });

  it('fails closed (401) if wired without authenticate in front of it', async () => {
    const res = await request(app).get('/role-without-authenticate');

    expect(res.status).toBe(401);
  });
});
