import { useId } from 'react';
import type { BookingItem } from '../api/types';
import { formatEventDate, formatPrice } from '../lib/format';
import { Button } from './Button';
import { Ticket } from './Ticket';

interface BookingCardProps {
  booking: BookingItem;
  /** Called with the Cancel button so the page can return focus to it if the dialog is dismissed. */
  onCancel: (booking: BookingItem, trigger: HTMLButtonElement) => void;
}

/** One booking as a ticket: the event's date on the stub, what was bought on the body. */
export function BookingCard({ booking, onCancel }: BookingCardProps) {
  const titleId = useId();
  const { event } = booking;
  const date = formatEventDate(event.eventDate);
  const isCancelled = booking.status === 'cancelled';

  return (
    <article aria-labelledby={titleId} className={isCancelled ? 'opacity-80' : undefined}>
      <Ticket
        compact
        stub={
          <div className="flex items-center gap-4">
            <time
              dateTime={event.eventDate}
              title={date.full}
              className={`flex w-16 shrink-0 flex-col items-center rounded-lg px-2 py-2 leading-none ${
                isCancelled ? 'bg-line text-ink-muted' : 'bg-marigold text-ink'
              }`}
            >
              <span className="text-sm font-semibold">{date.month}</span>
              <span className="font-display text-3xl font-extrabold">{date.day}</span>
            </time>
            <div className="min-w-0 flex-1">
              <p className="text-sm text-ink-muted">{date.weekday}</p>
              <p className="font-medium">{date.time}</p>
            </div>
            <span
              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                isCancelled ? 'bg-danger-soft text-danger' : 'bg-brand-soft text-brand-dark'
              }`}
            >
              {isCancelled ? 'Cancelled' : 'Confirmed'}
            </span>
          </div>
        }
      >
        <h2 id={titleId} className="font-display text-xl font-bold leading-snug tracking-tight">
          {event.name}
        </h2>
        <p className="mt-1 text-ink-muted">{event.venue}</p>

        <div className="mt-4 flex items-end justify-between gap-3">
          <div>
            <p className="font-medium">
              {booking.tickets} {booking.tickets === 1 ? 'ticket' : 'tickets'}
            </p>
            <p className="font-display text-2xl font-extrabold">{formatPrice(booking.totalPrice)}</p>
          </div>
          {booking.cancellable && (
            <Button
              variant="ghost"
              className="border border-line"
              onClick={(clickEvent) => onCancel(booking, clickEvent.currentTarget)}
            >
              Cancel
            </Button>
          )}
        </div>

        <p className="mt-4 text-sm text-ink-muted">Booked on {formatEventDate(booking.bookedAt).full}</p>
        {isCancelled && booking.cancelledAt && (
          <p className="mt-0.5 text-sm text-ink-muted">
            Cancelled on {formatEventDate(booking.cancelledAt).full}
          </p>
        )}
        {!isCancelled && !booking.cancellable && (
          <p className="mt-2 text-sm font-medium text-ink-muted">
            This event has started, so the booking can no longer be cancelled.
          </p>
        )}
      </Ticket>
    </article>
  );
}
