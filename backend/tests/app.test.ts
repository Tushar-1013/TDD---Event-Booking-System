import request from 'supertest';
import { createApp } from '../src/app';
import { buildFakeServices } from './helpers/fakes';

describe('app skeleton', () => {
  it('returns a JSON 404 for unknown routes', async () => {
    const res = await request(createApp(buildFakeServices())).get('/api/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Route not found' });
  });

  it('returns a JSON 400 for malformed JSON bodies', async () => {
    const res = await request(createApp(buildFakeServices()))
      .post('/api/anything')
      .set('Content-Type', 'application/json')
      .send('{ not valid json');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Malformed JSON body' });
  });
});
