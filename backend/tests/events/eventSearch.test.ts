import { ValidationError } from '../../src/errors';
import { EventService } from '../../src/modules/events/eventService';
import { InMemoryEventRepository } from '../helpers/fakes';

const NOW = new Date('2026-12-13T10:00:00.000Z');

const base = {
  eventCode: 'X',
  name: 'Event',
  venue: 'Venue',
  category: 'concert',
  eventDate: '2027-01-10T19:00:00.000Z',
  ticketPrice: 50,
  seatsAvailable: 100,
};

/** Seeds four events: three upcoming and one that has already started. */
async function buildSeededService() {
  const events = new InMemoryEventRepository();
  const service = new EventService({ events, clock: () => NOW });
  await service.create({ ...base, eventCode: 'ROCK-1', name: 'Rock Night', venue: 'City Arena' });
  await service.create({
    ...base, eventCode: 'TECH-1', name: 'Tech Summit', venue: 'Convention Center',
    category: 'conference', eventDate: '2027-02-15T09:00:00.000Z', ticketPrice: 200,
  });
  await service.create({
    ...base, eventCode: 'HAMLET', name: 'Hamlet', venue: 'City Theatre',
    category: 'theatre', eventDate: '2027-03-20T18:00:00.000Z', ticketPrice: 30.5,
  });
  await events.create({
    eventCode: 'PAST-1', name: 'Old Rock Show', venue: 'City Arena', category: 'concert',
    eventDate: new Date('2026-06-01T19:00:00Z'), ticketPrice: 20, seatsAvailable: 10,
  });
  return service;
}

describe('EventService.search', () => {
  const codes = async (service: EventService, query: unknown) =>
    (await service.search(query)).map((e) => e.eventCode);

  it('returns every live event, earliest first, when no query is given', async () => {
    const service = await buildSeededService();

    const all = ['PAST-1', 'ROCK-1', 'TECH-1', 'HAMLET'];
    expect(await codes(service, {})).toEqual(all);
    expect(await codes(service, undefined)).toEqual(all);
  });

  it('filters by name, venue and category', async () => {
    const service = await buildSeededService();

    expect(await codes(service, { name: 'rock' })).toEqual(['PAST-1', 'ROCK-1']);
    expect(await codes(service, { venue: 'CITY' })).toEqual(['PAST-1', 'ROCK-1', 'HAMLET']);
    expect(await codes(service, { category: 'Conference' })).toEqual(['TECH-1']);
  });

  it('trims text filters and ignores blank ones', async () => {
    const service = await buildSeededService();

    expect(await codes(service, { name: '  tech  ' })).toEqual(['TECH-1']);
    expect(await codes(service, { name: '   ', category: '', venue: '' })).toHaveLength(4);
  });

  it('parses price filters from query-string text, including decimals', async () => {
    const service = await buildSeededService();

    expect(await codes(service, { minPrice: '30', maxPrice: '50' })).toEqual(['ROCK-1', 'HAMLET']);
    expect(await codes(service, { maxPrice: '30.5' })).toEqual(['PAST-1', 'HAMLET']);
  });

  it('treats a date-only bound as the whole day in UTC (inclusive)', async () => {
    const service = await buildSeededService();

    expect(await codes(service, { dateFrom: '2027-01-10', dateTo: '2027-01-10' })).toEqual(['ROCK-1']);
    expect(await codes(service, { dateFrom: '2027-02-01', dateTo: '2027-03-31' })).toEqual([
      'TECH-1',
      'HAMLET',
    ]);
  });

  it('respects the exact instant of a full ISO date-time bound', async () => {
    const service = await buildSeededService();

    expect(await codes(service, { dateFrom: '2027-01-10T19:00:01Z', dateTo: '2027-02-15T09:00:00Z' })).toEqual([
      'TECH-1',
    ]);
  });

  it('combines filters and ignores unknown parameters', async () => {
    const service = await buildSeededService();

    expect(await codes(service, { category: 'concert', maxPrice: '40', sort: 'price' })).toEqual(['PAST-1']);
  });

  it.each([
    ['minPrice', { minPrice: 'abc' }],
    ['minPrice', { minPrice: '-5' }],
    ['maxPrice', { maxPrice: 'Infinity' }],
    ['maxPrice', { maxPrice: '1e3' }],
    ['dateFrom', { dateFrom: 'yesterday' }],
    ['dateTo', { dateTo: '2027-02-30' }],
    ['name', { name: ['a', 'b'] }],
  ])('rejects an invalid %s (%j) with a field-level message', async (field, query) => {
    const service = await buildSeededService();

    const attempt = service.search(query);

    await expect(attempt).rejects.toThrow(ValidationError);
    await expect(attempt).rejects.toMatchObject({ details: { [field]: expect.any(String) } });
  });

  it('rejects a reversed price range and a reversed date range', async () => {
    const service = await buildSeededService();

    await expect(service.search({ minPrice: '100', maxPrice: '10' })).rejects.toMatchObject({
      details: { minPrice: expect.any(String) },
    });
    await expect(service.search({ dateFrom: '2027-03-01', dateTo: '2027-01-01' })).rejects.toMatchObject({
      details: { dateFrom: expect.any(String) },
    });
  });
});
