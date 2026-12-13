import { useId } from 'react';
import type { EventItem } from '../api/types';
import { formatEventDate, formatPrice, hasStarted } from '../lib/format';
import { Button } from './Button';
import { Ticket } from './Ticket';

interface EventCardProps {
  event: EventItem;
  /** "Now" used to decide whether the event has started; refreshed whenever the list is loaded. */
  now: Date;
  /** Called with the Book button so the page can return focus to it when the dialog closes. */
  onBook: (event: EventItem, trigger: HTMLButtonElement) => void;
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** One event as a ticket: date on the stub, details and the Book action on the body. */
export function EventCard({ event, now, onBook }: EventCardProps) {
  const titleId = useId();
  const date = formatEventDate(event.eventDate);
  const started = hasStarted(event.eventDate, now);
  const soldOut = event.seatsAvailable === 0;

  return (
    <article aria-labelledby={titleId}>
      <Ticket
        compact
        stub={
          <div className="flex items-center gap-4">
            <time
              dateTime={event.eventDate}
              title={date.full}
              className="flex w-16 shrink-0 flex-col items-center rounded-lg bg-marigold px-2 py-2 leading-none text-ink"
            >
              <span className="text-sm font-semibold">{date.month}</span>
              <span className="font-display text-3xl font-extrabold">{date.day}</span>
            </time>
            <div className="min-w-0 flex-1">
              <p className="text-sm text-ink-muted">{date.weekday}</p>
              <p className="font-medium">{date.time}</p>
            </div>
            <span className="rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand-dark">
              {capitalize(event.category)}
            </span>
          </div>
        }
      >
        <h2 id={titleId} className="font-display text-xl font-bold leading-snug tracking-tight">
          {event.name}
        </h2>
        <p className="mt-1 text-ink-muted">{event.venue}</p>

        <div className="mt-5 flex items-end justify-between gap-3">
          <div>
            <p className="font-display text-2xl font-extrabold">{formatPrice(event.ticketPrice)}</p>
            <AvailabilityNote started={started} seats={event.seatsAvailable} />
          </div>
          <Button
            disabled={started || soldOut}
            onClick={(clickEvent) => onBook(event, clickEvent.currentTarget)}
          >
            Book
          </Button>
        </div>
      </Ticket>
    </article>
  );
}

/** Why Book may be unavailable, or how many seats are left. */
function AvailabilityNote({ started, seats }: { started: boolean; seats: number }) {
  if (started) return <p className="mt-0.5 text-sm font-medium text-ink-muted">Started</p>;
  if (seats === 0) return <p className="mt-0.5 text-sm font-medium text-danger">Sold out</p>;
  const lowStock = seats <= 5;
  return (
    <p className={`mt-0.5 text-sm ${lowStock ? 'font-semibold text-danger' : 'text-ink-muted'}`}>
      {seats} {seats === 1 ? 'seat' : 'seats'} left
    </p>
  );
}
