import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../api/client';
import type { EventItem } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { AddSeatsDialog } from '../components/AddSeatsDialog';
import { Button } from '../components/Button';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EventFormDialog } from '../components/EventFormDialog';
import { formatEventDate, formatPrice, hasStarted } from '../lib/format';

type Listing =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; events: EventItem[]; loadedAt: Date };

/** Which dialog is open, and for which event. */
type DialogState =
  | { kind: 'create' }
  | { kind: 'edit'; event: EventItem }
  | { kind: 'seats'; event: EventItem }
  | { kind: 'delete'; event: EventItem }
  | null;

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export default function AdminPage() {
  const { api } = useAuth();
  const [listing, setListing] = useState<Listing>({ status: 'loading' });
  const [dialog, setDialog] = useState<DialogState>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const latestRequest = useRef(0);

  /**
   * Loads every live event. The search endpoint (with no filters) is used instead of the plain
   * list because it also returns events that have already started, which admins may need to fix.
   */
  const load = useCallback(
    async ({ silent = false } = {}) => {
      const requestId = ++latestRequest.current;
      if (!silent) setListing({ status: 'loading' });
      try {
        const events = await api.get<EventItem[]>('/api/events/search');
        if (requestId === latestRequest.current) setListing({ status: 'ready', events, loadedAt: new Date() });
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

  // When a dialog closes, put keyboard focus back on the control that opened it.
  useEffect(() => {
    if (dialog === null) trigger.current?.focus();
  }, [dialog]);

  const closeDialog = useCallback(() => setDialog(null), []);

  function openDialog(next: Exclude<DialogState, null>, button: HTMLButtonElement) {
    trigger.current = button;
    setNotice(null);
    setDialog(next);
  }

  /** Closes the dialog, announces what happened and refreshes the table. */
  function finish(message: string) {
    setDialog(null);
    setNotice(message);
    void load({ silent: true });
  }

  async function deleteEvent(event: EventItem) {
    try {
      await api.delete(`/api/events/${event.id}`);
      finish(`Deleted ${event.name}.`);
    } catch (error) {
      void load({ silent: true }); // the event may already be gone: refresh, and let the dialog show why
      throw error;
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-4xl font-extrabold tracking-tight">Manage events</h1>
        <Button onClick={(click) => openDialog({ kind: 'create' }, click.currentTarget)}>New event</Button>
      </div>

      {notice && (
        <p role="status" className="rounded-lg bg-brand-soft px-4 py-3 font-medium text-brand-dark">
          {notice}
        </p>
      )}

      {listing.status === 'loading' && (
        <p role="status" className="text-ink-muted">
          Loading events…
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
        (listing.events.length === 0 ? (
          <p className="text-lg text-ink-muted">No events yet. Create the first one.</p>
        ) : (
          <div className="overflow-x-auto rounded-2xl bg-white shadow-[0_10px_30px_-20px_rgb(27_27_58/0.35)]">
            <table className="w-full min-w-[56rem] text-left text-sm">
              <caption className="sr-only">All events</caption>
              <thead>
                <tr className="border-b border-line text-ink-muted">
                  {['Code', 'Name', 'Venue', 'Category', 'Date', 'Price', 'Seats', 'Actions'].map((heading) => (
                    <th key={heading} scope="col" className="px-4 py-3 font-semibold">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {listing.events.map((event) => {
                  const date = formatEventDate(event.eventDate);
                  return (
                    <tr key={event.id} className="border-b border-line last:border-0">
                      <td className="px-4 py-3 font-medium">{event.eventCode}</td>
                      <td className="px-4 py-3 font-semibold">{event.name}</td>
                      <td className="px-4 py-3">{event.venue}</td>
                      <td className="px-4 py-3">{capitalize(event.category)}</td>
                      <td className="px-4 py-3">
                        {date.full}, {date.time}
                        {hasStarted(event.eventDate, listing.loadedAt) && (
                          <span className="ml-2 rounded-full bg-line px-2 py-0.5 text-xs font-semibold text-ink-muted">
                            Started
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">{formatPrice(event.ticketPrice)}</td>
                      <td className="px-4 py-3">{event.seatsAvailable}</td>
                      <td className="px-4 py-3">
                        <div className="flex gap-1">
                          <Button
                            variant="ghost"
                            aria-label={`Edit ${event.name}`}
                            onClick={(click) => openDialog({ kind: 'edit', event }, click.currentTarget)}
                          >
                            Edit
                          </Button>
                          <Button
                            variant="ghost"
                            aria-label={`Add seats to ${event.name}`}
                            onClick={(click) => openDialog({ kind: 'seats', event }, click.currentTarget)}
                          >
                            Add seats
                          </Button>
                          <Button
                            variant="ghost"
                            className="text-danger hover:bg-danger-soft"
                            aria-label={`Delete ${event.name}`}
                            onClick={(click) => openDialog({ kind: 'delete', event }, click.currentTarget)}
                          >
                            Delete
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}

      {(dialog?.kind === 'create' || dialog?.kind === 'edit') && (
        <EventFormDialog
          event={dialog.kind === 'edit' ? dialog.event : null}
          onClose={closeDialog}
          onSaved={finish}
        />
      )}

      {dialog?.kind === 'seats' && (
        <AddSeatsDialog
          event={dialog.event}
          onClose={closeDialog}
          onAdded={(seats) =>
            finish(`Added ${seats} ${seats === 1 ? 'seat' : 'seats'} to ${dialog.event.name}.`)
          }
        />
      )}

      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          title="Delete this event?"
          confirmLabel="Yes, delete event"
          pendingLabel="Deleting…"
          dismissLabel="Keep event"
          onConfirm={() => deleteEvent(dialog.event)}
          onClose={closeDialog}
        >
          {dialog.event.name} will be removed from the event list and can no longer be booked.
          Existing bookings are kept.
        </ConfirmDialog>
      )}
    </div>
  );
}
