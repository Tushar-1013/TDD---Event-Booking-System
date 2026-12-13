import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../api/client';
import type { EventItem } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { BookingDialog } from '../components/BookingDialog';
import { Button } from '../components/Button';
import { EventCard } from '../components/EventCard';
import { EMPTY_FILTERS, FilterBar, FilterValues } from '../components/FilterBar';

type Filters = Partial<Record<keyof FilterValues, string>>;

type Listing =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; events: EventItem[]; loadedAt: Date };

/** Keeps only the filters the user actually filled in (the API treats blank as "no filter"). */
function activeFilters(values: FilterValues): Filters | null {
  const entries = Object.entries(values)
    .map(([key, value]) => [key, value.trim()] as const)
    .filter(([, value]) => value !== '');
  return entries.length > 0 ? Object.fromEntries(entries) : null;
}

export default function EventsPage() {
  const { api } = useAuth();
  const [listing, setListing] = useState<Listing>({ status: 'loading' });
  const [values, setValues] = useState<FilterValues>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<Filters | null>(null); // null = the plain upcoming list
  const [filterErrors, setFilterErrors] = useState<Record<string, string>>({});
  const [bookingFor, setBookingFor] = useState<EventItem | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const bookButton = useRef<HTMLButtonElement | null>(null);
  const latestRequest = useRef(0);
  /** The last successfully loaded listing, restored when a filter is rejected. */
  const lastReady = useRef<Listing | null>(null);

  /**
   * Loads the upcoming list (filters = null) or search results. If requests overlap, only the
   * newest one is allowed to update the screen. `silent` refreshes without a loading flash.
   */
  const load = useCallback(
    async (filters: Filters | null, { silent = false } = {}) => {
      const requestId = ++latestRequest.current;
      if (!silent) setListing({ status: 'loading' });
      try {
        const events = filters
          ? await api.get<EventItem[]>('/api/events/search', { query: filters })
          : await api.get<EventItem[]>('/api/events');
        if (requestId !== latestRequest.current) return;
        setApplied(filters);
        setFilterErrors({});
        const ready: Listing = { status: 'ready', events, loadedAt: new Date() };
        lastReady.current = ready;
        setListing(ready);
      } catch (error) {
        if (requestId !== latestRequest.current) return;
        if (error instanceof ApiError && error.details) {
          // The backend rejected a filter: show its message by the field and keep the current list.
          setFilterErrors(error.details);
          setListing(lastReady.current ?? { status: 'ready', events: [], loadedAt: new Date() });
          return;
        }
        setListing({
          status: 'error',
          message: error instanceof ApiError ? error.message : 'Something went wrong. Try again.',
        });
      }
    },
    [api],
  );

  useEffect(() => {
    void load(null);
  }, [load]);

  // When the dialog closes, put keyboard focus back on the Book button that opened it.
  useEffect(() => {
    if (bookingFor === null) bookButton.current?.focus();
  }, [bookingFor]);

  function search() {
    const filters = activeFilters(values);
    setFilterErrors({});
    void load(filters);
  }

  function clearFilters() {
    setValues(EMPTY_FILTERS);
    setFilterErrors({});
    void load(null);
  }

  const closeDialog = useCallback(() => setBookingFor(null), []);

  function handleBooked(event: EventItem, tickets: number) {
    setBookingFor(null);
    setNotice(`Booked ${tickets} ${tickets === 1 ? 'ticket' : 'tickets'} for ${event.name}.`);
    void load(applied, { silent: true });
  }

  const events = listing.status === 'ready' ? listing.events : [];

  return (
    <div className="space-y-6">
      <h1 className="font-display text-4xl font-extrabold tracking-tight">Upcoming events</h1>

      <FilterBar
        values={values}
        errors={filterErrors}
        busy={listing.status === 'loading'}
        onChange={(field, value) => {
          setValues((current) => ({ ...current, [field]: value }));
          setFilterErrors((current) => {
            const { [field]: _removed, ...rest } = current;
            return rest;
          });
        }}
        onSearch={search}
        onClear={clearFilters}
      />

      {notice && (
        <div role="status" className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-brand-soft px-4 py-3 font-medium text-brand-dark">
          <span>{notice}</span>
          <Link to="/bookings" className="font-semibold underline underline-offset-2">
            View my bookings
          </Link>
        </div>
      )}

      {listing.status === 'loading' && (
        <p role="status" className="text-ink-muted">
          Loading events…
        </p>
      )}

      {listing.status === 'error' && (
        <div role="alert" className="flex flex-wrap items-center gap-4 rounded-lg bg-danger-soft px-4 py-3 text-danger">
          <span className="font-medium">{listing.message}</span>
          <Button variant="ghost" onClick={() => void load(applied)}>
            Try again
          </Button>
        </div>
      )}

      {listing.status === 'ready' && (
        <>
          {applied && (
            <p role="status" className="text-ink-muted">
              {events.length} {events.length === 1 ? 'event' : 'events'} found
            </p>
          )}

          {events.length === 0 ? (
            applied ? (
              <div className="flex flex-wrap items-center gap-3 text-lg text-ink-muted">
                <p>No events match your filters.</p>
                <Button variant="ghost" onClick={clearFilters}>
                  Clear filters
                </Button>
              </div>
            ) : (
              <p className="text-lg text-ink-muted">No upcoming events yet.</p>
            )
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {events.map((event) => (
                <EventCard
                  key={event.id}
                  event={event}
                  now={listing.loadedAt}
                  onBook={(selected, trigger) => {
                    bookButton.current = trigger;
                    setNotice(null);
                    setBookingFor(selected);
                  }}
                />
              ))}
            </div>
          )}
        </>
      )}

      {bookingFor && (
        <BookingDialog
          event={bookingFor}
          onClose={closeDialog}
          onBooked={(tickets) => handleBooked(bookingFor, tickets)}
          onRejected={() => void load(applied, { silent: true })}
        />
      )}
    </div>
  );
}
