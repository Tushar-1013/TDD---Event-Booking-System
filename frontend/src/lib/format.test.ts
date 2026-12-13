import { formatEventDate, formatPrice, hasStarted } from './format';

describe('formatPrice', () => {
  it('formats prices as currency with two decimals', () => {
    expect(formatPrice(49.5)).toBe('$49.50');
    expect(formatPrice(1200)).toBe('$1,200.00');
  });

  it('shows free events as "Free"', () => {
    expect(formatPrice(0)).toBe('Free');
  });
});

describe('formatEventDate', () => {
  it('splits an ISO date-time into the parts a ticket stub shows (local time, here UTC)', () => {
    const parts = formatEventDate('2099-01-20T19:30:00.000Z');

    expect(parts.month).toBe('Jan');
    expect(parts.day).toBe('20');
    expect(parts.time).toMatch(/^7:30\sPM$/);
  });

  it('includes a full readable date for screen readers and tooltips', () => {
    expect(formatEventDate('2099-01-20T19:30:00.000Z').full).toMatch(/20 Jan 2099/);
  });
});

describe('hasStarted', () => {
  const now = new Date('2026-12-13T10:00:00.000Z');

  it('is true for an event in the past', () => {
    expect(hasStarted('2026-12-01T10:00:00.000Z', now)).toBe(true);
  });

  it('is true for an event starting exactly now (matches the backend rule)', () => {
    expect(hasStarted('2026-12-13T10:00:00.000Z', now)).toBe(true);
  });

  it('is false for a future event', () => {
    expect(hasStarted('2026-12-13T10:00:01.000Z', now)).toBe(false);
  });
});
