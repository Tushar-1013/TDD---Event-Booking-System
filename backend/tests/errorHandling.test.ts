import request from 'supertest';
import { createApp } from '../src/app';
import { ConflictError, ValidationError } from '../src/errors';
import { AuthService } from '../src/modules/auth/authService';
import { buildFakeServices } from './helpers/fakes';

/** Builds an app whose register endpoint fails with the given error. */
function appThatFailsWith(error: Error) {
  const authService = { register: jest.fn().mockRejectedValue(error), login: jest.fn() };
  return createApp(buildFakeServices({ authService: authService as unknown as AuthService }));
}

describe('central error handler', () => {
  afterEach(() => jest.restoreAllMocks());

  it('maps an AppError to its status code and message', async () => {
    const res = await request(appThatFailsWith(new ConflictError('already there')))
      .post('/api/auth/register')
      .send({});

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: 'already there' });
  });

  it('includes field details for validation errors', async () => {
    const res = await request(
      appThatFailsWith(new ValidationError('Invalid input', { email: 'bad' })),
    )
      .post('/api/auth/register')
      .send({});

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Invalid input', details: { email: 'bad' } });
  });

  it('hides internals of unexpected errors behind a generic 500 and logs them', async () => {
    const logged = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const res = await request(appThatFailsWith(new Error('connection to db-prod:5432 refused')))
      .post('/api/auth/register')
      .send({});

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'Internal server error' });
    expect(res.text).not.toContain('db-prod');
    expect(logged).toHaveBeenCalled();
  });
});
