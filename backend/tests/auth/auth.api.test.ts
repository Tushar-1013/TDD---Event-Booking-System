import request from 'supertest';
import { Pool } from 'pg';
import { createTestApp, testTokenService } from '../helpers/app';
import { createTestPool, resetDatabase, truncateAll } from '../helpers/db';

const credentials = { name: 'Jane Doe', email: 'jane@example.com', password: 'S3cret-pass' };

describe('Auth API', () => {
  let pool: Pool;
  let app: ReturnType<typeof createTestApp>;

  beforeAll(async () => {
    pool = createTestPool();
    await resetDatabase(pool);
    app = createTestApp(pool);
  });
  beforeEach(() => truncateAll(pool));
  afterAll(() => pool.end());

  describe('POST /api/auth/register', () => {
    it('creates the account and returns 201 with a token and the public user', async () => {
      const res = await request(app).post('/api/auth/register').send(credentials);

      expect(res.status).toBe(201);
      expect(res.body.user).toEqual({
        id: expect.any(String),
        name: 'Jane Doe',
        email: 'jane@example.com',
        role: 'user',
      });
      expect(testTokenService.verify(res.body.token)).toEqual({
        userId: res.body.user.id,
        role: 'user',
      });
    });

    it('never exposes the password or its hash', async () => {
      const res = await request(app).post('/api/auth/register').send(credentials);

      expect(res.text).not.toContain('S3cret-pass');
      expect(res.text.toLowerCase()).not.toContain('hash');
    });

    it('stores only a bcrypt hash of the password', async () => {
      await request(app).post('/api/auth/register').send(credentials);

      const { rows } = await pool.query('SELECT password_hash FROM users');
      expect(rows[0].password_hash).toMatch(/^\$2[aby]\$/);
      expect(rows[0].password_hash).not.toContain('S3cret-pass');
    });

    it('ignores a role supplied by the client (no self-promotion to admin)', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ ...credentials, role: 'admin' });

      expect(res.status).toBe(201);
      expect(res.body.user.role).toBe('user');
    });

    it('returns 400 with field details for invalid input', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ name: '', email: 'nope', password: 'short' });

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        error: 'Invalid input',
        details: {
          name: expect.any(String),
          email: expect.any(String),
          password: expect.any(String),
        },
      });
    });

    it('returns 400 when the body is empty', async () => {
      const res = await request(app).post('/api/auth/register');

      expect(res.status).toBe(400);
    });

    it('returns 409 when the email is already registered (any case)', async () => {
      await request(app).post('/api/auth/register').send(credentials);

      const res = await request(app)
        .post('/api/auth/register')
        .send({ ...credentials, email: 'JANE@EXAMPLE.COM' });

      expect(res.status).toBe(409);
      expect(res.body).toEqual({ error: 'An account with this email already exists' });
    });
  });

  describe('POST /api/auth/login', () => {
    beforeEach(async () => {
      await request(app).post('/api/auth/register').send(credentials);
    });

    it('returns 200 with a token for the registered user', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'jane@example.com', password: 'S3cret-pass' });

      expect(res.status).toBe(200);
      expect(res.body.user.email).toBe('jane@example.com');
      expect(testTokenService.verify(res.body.token)).toEqual({
        userId: res.body.user.id,
        role: 'user',
      });
    });

    it('returns 401 for a wrong password', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'jane@example.com', password: 'wrong-password' });

      expect(res.status).toBe(401);
      expect(res.body).toEqual({ error: 'Invalid email or password' });
    });

    it('returns the identical 401 for an unknown email', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'ghost@example.com', password: 'S3cret-pass' });

      expect(res.status).toBe(401);
      expect(res.body).toEqual({ error: 'Invalid email or password' });
    });

    it('returns 400 when credentials are missing', async () => {
      const res = await request(app).post('/api/auth/login').send({});

      expect(res.status).toBe(400);
    });
  });
});
