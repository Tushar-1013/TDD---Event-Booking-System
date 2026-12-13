/** ISO 4217 currency code; the API has no currency, so it is a build-time setting. */
const CURRENCY: string = import.meta.env.VITE_CURRENCY ?? 'USD';

const priceFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: CURRENCY });

/** "$49.50", or "Free" for a price of 0. */
export function formatPrice(price: number): string {
  return price === 0 ? 'Free' : priceFormat.format(price);
}

export interface EventDateParts {
  weekday: string;
  month: string;
  day: string;
  time: string;
  /** A complete readable date, e.g. "Wed, 20 Jan 2099". */
  full: string;
}

/** Splits an ISO date-time into the pieces a ticket stub shows, in the viewer's local time. */
export function formatEventDate(iso: string): EventDateParts {
  const date = new Date(iso);
  const weekday = date.toLocaleDateString('en-US', { weekday: 'short' });
  const month = date.toLocaleDateString('en-US', { month: 'short' });
  const day = String(date.getDate());
  const time = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return { weekday, month, day, time, full: `${weekday}, ${day} ${month} ${date.getFullYear()}` };
}

/** Same rule as the backend: an event starting exactly now counts as started. */
export function hasStarted(eventDate: string, now: Date = new Date()): boolean {
  return new Date(eventDate) <= now;
}
