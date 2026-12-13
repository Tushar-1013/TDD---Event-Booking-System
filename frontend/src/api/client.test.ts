import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { ApiError, createApiClient } from './client';

const BASE = 'http://api.test';
const server = setupServer();

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function build(token: string | null = null) {
  const onUnauthorized = vi.fn();
  const client = createApiClient({ baseUrl: BASE, getToken: () => token, onUnauthorized });
  return { client, onUnauthorized };
}

describe('api client: requests', () => {
  it('sends no Authorization header when there is no token', async () => {
    let header: string | null = 'unset';
    server.use(
      http.get(`${BASE}/api/events`, ({ request }) => {
        header = request.headers.get('authorization');
        return HttpResponse.json([]);
      }),
    );

    await build().client.get('/api/events');

    expect(header).toBeNull();
  });

  it('attaches the token as a Bearer Authorization header', async () => {
    let header: string | null = null;
    server.use(
      http.get(`${BASE}/api/events`, ({ request }) => {
        header = request.headers.get('authorization');
        return HttpResponse.json([]);
      }),
    );

    await build('abc.def.ghi').client.get('/api/events');

    expect(header).toBe('Bearer abc.def.ghi');
  });

  it('sends a JSON body with the right content type on POST', async () => {
    let received: { type: string | null; body: unknown } | null = null;
    server.use(
      http.post(`${BASE}/api/auth/login`, async ({ request }) => {
        received = { type: request.headers.get('content-type'), body: await request.json() };
        return HttpResponse.json({ ok: true });
      }),
    );

    await build().client.post('/api/auth/login', { email: 'a@b.co', password: 'secret-pass' });

    expect(received).toEqual({
      type: 'application/json',
      body: { email: 'a@b.co', password: 'secret-pass' },
    });
  });

  it('supports PUT and DELETE', async () => {
    const methods: string[] = [];
    server.use(
      http.put(`${BASE}/api/events/1`, () => {
        methods.push('PUT');
        return HttpResponse.json({});
      }),
      http.delete(`${BASE}/api/events/1`, () => {
        methods.push('DELETE');
        return new HttpResponse(null, { status: 204 });
      }),
    );

    const { client } = build();
    await client.put('/api/events/1', { venue: 'Hall' });
    await client.delete('/api/events/1');

    expect(methods).toEqual(['PUT', 'DELETE']);
  });

  it('builds a query string, skipping empty and undefined values', async () => {
    let search = '';
    server.use(
      http.get(`${BASE}/api/events/search`, ({ request }) => {
        search = new URL(request.url).search;
        return HttpResponse.json([]);
      }),
    );

    await build().client.get('/api/events/search', {
      query: { name: 'rock n roll', category: '', venue: undefined, minPrice: 10 },
    });

    expect(search).toBe('?name=rock+n+roll&minPrice=10');
  });

  it('returns the parsed JSON body', async () => {
    server.use(http.get(`${BASE}/api/events`, () => HttpResponse.json([{ id: '1' }])));

    await expect(build().client.get('/api/events')).resolves.toEqual([{ id: '1' }]);
  });

  it('returns undefined for a 204 No Content response', async () => {
    server.use(http.delete(`${BASE}/api/events/1`, () => new HttpResponse(null, { status: 204 })));

    await expect(build().client.delete('/api/events/1')).resolves.toBeUndefined();
  });
});

describe('api client: errors', () => {
  it('turns an error response into an ApiError carrying status, message and field details', async () => {
    server.use(
      http.post(`${BASE}/api/auth/register`, () =>
        HttpResponse.json(
          { error: 'Invalid input', details: { email: 'Must be a valid email address' } },
          { status: 400 },
        ),
      ),
    );

    const attempt = build().client.post('/api/auth/register', {});

    await expect(attempt).rejects.toBeInstanceOf(ApiError);
    await expect(attempt).rejects.toMatchObject({
      status: 400,
      message: 'Invalid input',
      details: { email: 'Must be a valid email address' },
    });
  });

  it('falls back to a generic message when the error body is not the expected JSON', async () => {
    server.use(
      http.get(`${BASE}/api/events`, () => new HttpResponse('<html>Bad gateway</html>', { status: 502 })),
    );

    await expect(build().client.get('/api/events')).rejects.toMatchObject({
      status: 502,
      message: 'Something went wrong (502)',
    });
  });

  it('reports an unreachable server as an ApiError with status 0', async () => {
    server.use(http.get(`${BASE}/api/events`, () => HttpResponse.error()));

    await expect(build().client.get('/api/events')).rejects.toMatchObject({
      status: 0,
      message: 'Cannot reach the server. Check your connection and try again.',
    });
  });

  it('signs the user out when a request that carried a token gets 401 (expired or revoked)', async () => {
    server.use(http.get(`${BASE}/api/bookings/me`, () => HttpResponse.json({ error: 'Invalid or expired token' }, { status: 401 })));
    const { client, onUnauthorized } = build('stale-token');

    await expect(client.get('/api/bookings/me')).rejects.toMatchObject({ status: 401 });

    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('does not sign anyone out for a 401 on a request without a token (wrong login credentials)', async () => {
    server.use(
      http.post(`${BASE}/api/auth/login`, () =>
        HttpResponse.json({ error: 'Invalid email or password' }, { status: 401 }),
      ),
    );
    const { client, onUnauthorized } = build(null);

    await expect(client.post('/api/auth/login', {})).rejects.toMatchObject({
      status: 401,
      message: 'Invalid email or password',
    });

    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('does not sign the user out for other errors such as 403 or 409', async () => {
    server.use(
      http.post(`${BASE}/api/events`, () => HttpResponse.json({ error: 'Forbidden' }, { status: 403 })),
    );
    const { client, onUnauthorized } = build('valid-token');

    await expect(client.post('/api/events', {})).rejects.toMatchObject({ status: 403 });

    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});
