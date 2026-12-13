import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../api/client';
import type { BookingItem } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { BookingCard } from '../components/BookingCard';
import { Button } from '../components/Button';
import { ConfirmDialog } from '../components/ConfirmDialog';

type Listing =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; bookings: BookingItem[] };

export default function MyBookingsPage() {
  const { api } = useAuth();
  const [listing, setListing] = useState<Listing>({ status: 'loading' });
  const [cancelling, setCancelling] = useState<BookingItem | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const cancelButton = useRef<HTMLButtonElement | null>(null);
  const latestRequest = useRef(0);

  /** Loads the bookings; if requests overlap only the newest may update the screen. */
  const load = useCallback(
    async ({ silent = false } = {}) => {
      const requestId = ++latestRequest.current;
      if (!silent) setListing({ status: 'loading' });
      try {
        const bookings = await api.get<BookingItem[]>('/api/bookings/me');
        if (requestId === latestRequest.current) setListing({ status: 'ready', bookings });
      } catch (error) {
        if (requestId !== latestRequest.current) return;
        setListing({
          status: 'error',
          message: error instanceof ApiError ? error.message : 'Something went wrong. Try again.',
        });
      }
    },
    [api],
  );

  useEffect(() => {
    void load();
  }, [load]);

  // When the dialog closes, put keyboard focus back on the Cancel button that opened it.
  useEffect(() => {
    if (cancelling === null) cancelButton.current?.focus();
  }, [cancelling]);

  const closeDialog = useCallback(() => setCancelling(null), []);

  async function confirmCancel(booking: BookingItem) {
    try {
      const updated = await api.post<BookingItem>(`/api/bookings/${booking.id}/cancel`);
      setListing((current) =>
        current.status === 'ready'
          ? { status: 'ready', bookings: current.bookings.map((b) => (b.id === updated.id ? updated : b)) }
          : current,
      );
      setCancelling(null);
      setNotice(`Booking for ${booking.event.name} cancelled.`);
    } catch (error) {
      // The booking may have changed (event started, already cancelled): show the reason and refresh.
      void load({ silent: true });
      throw error;
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="font-display text-4xl font-extrabold tracking-tight">My bookings</h1>

      {notice && (
        <p role="status" className="rounded-lg bg-brand-soft px-4 py-3 font-medium text-brand-dark">
          {notice}
        </p>
      )}

      {listing.status === 'loading' && (
        <p role="status" className="text-ink-muted">
          Loading bookings…
        </p>
      )}

      {listing.status === 'error' && (
        <div role="alert" className="flex flex-wrap items-center gap-4 rounded-lg bg-danger-soft px-4 py-3 text-danger">
          <span className="font-medium">{listing.message}</span>
          <Button variant="ghost" onClick={() => void load()}>
            Try again
          </Button>
        </div>
      )}

      {listing.status === 'ready' &&
        (listing.bookings.length === 0 ? (
          <div className="flex flex-wrap items-center gap-3 text-lg text-ink-muted">
            <p>You have no bookings yet.</p>
            <Link to="/" className="font-semibold text-brand underline underline-offset-2">
              Browse events
            </Link>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {listing.bookings.map((booking) => (
              <BookingCard
                key={booking.id}
                booking={booking}
                onCancel={(selected, trigger) => {
                  cancelButton.current = trigger;
                  setNotice(null);
                  setCancelling(selected);
                }}
              />
            ))}
          </div>
        ))}

      {cancelling && (
        <ConfirmDialog
          title="Cancel this booking?"
          confirmLabel="Yes, cancel booking"
          pendingLabel="Cancelling…"
          dismissLabel="Keep booking"
          onConfirm={() => confirmCancel(cancelling)}
          onClose={closeDialog}
        >
          Your {cancelling.tickets} {cancelling.tickets === 1 ? 'ticket' : 'tickets'} for{' '}
          {cancelling.event.name} will be cancelled and go back on sale.
        </ConfirmDialog>
      )}
    </div>
  );
}
