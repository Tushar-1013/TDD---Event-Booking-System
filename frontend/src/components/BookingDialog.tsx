import { FormEvent, KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import { ApiError } from '../api/client';
import type { EventItem } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { FormErrors, NO_ERRORS, toFormErrors } from '../forms';
import { formatEventDate, formatPrice } from '../lib/format';
import { Button } from './Button';
import { FormAlert } from './FormAlert';
import { TextField } from './TextField';
import { Ticket } from './Ticket';

interface BookingDialogProps {
  event: EventItem;
  onClose: () => void;
  /** Called after the backend accepted the booking. */
  onBooked: (tickets: number) => void;
  /** Called when the backend refused (seats or start time changed) so the list can be refreshed. */
  onRejected: () => void;
}

const FOCUSABLE = 'button:not(:disabled), input:not(:disabled), a[href], select:not(:disabled)';

/** Modal for choosing how many tickets to book. A fresh instance is mounted on every open. */
export function BookingDialog({ event, onClose, onBooked, onRejected }: BookingDialogProps) {
  const { api } = useAuth();
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const quantityRef = useRef<HTMLInputElement>(null);
  const [quantity, setQuantity] = useState('1');
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<FormErrors>(NO_ERRORS);

  const tickets = Number(quantity);
  const validQuantity = quantity.trim() !== '' && Number.isInteger(tickets) && tickets >= 1;
  const total = validQuantity ? formatPrice(Math.round(event.ticketPrice * tickets * 100) / 100) : '–';
  const date = formatEventDate(event.eventDate);

  // Start with the quantity field focused, and let Escape close the dialog.
  useEffect(() => {
    quantityRef.current?.focus();
    function closeOnEscape(keyEvent: globalThis.KeyboardEvent) {
      if (keyEvent.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  /** Keeps Tab and Shift+Tab inside the dialog while it is open. */
  function trapFocus(keyEvent: KeyboardEvent) {
    if (keyEvent.key !== 'Tab' || !dialogRef.current) return;
    const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (keyEvent.shiftKey && document.activeElement === first) {
      keyEvent.preventDefault();
      last.focus();
    } else if (!keyEvent.shiftKey && document.activeElement === last) {
      keyEvent.preventDefault();
      first.focus();
    }
  }

  async function handleSubmit(submitEvent: FormEvent) {
    submitEvent.preventDefault();
    if (!validQuantity) {
      setErrors({ fields: { tickets: 'Choose at least 1 ticket' }, form: null });
      return;
    }
    setSubmitting(true);
    setErrors(NO_ERRORS);
    try {
      await api.post(`/api/events/${event.id}/book`, { tickets });
      onBooked(tickets);
    } catch (error) {
      setErrors(toFormErrors(error));
      setSubmitting(false);
      // The backend is the source of truth for seats and start time: refresh what the list shows.
      if (error instanceof ApiError && [400, 404, 409].includes(error.status)) onRejected();
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-ink/60 p-4"
      onMouseDown={(mouseEvent) => {
        if (mouseEvent.target === mouseEvent.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={trapFocus}
        className="w-full max-w-md"
      >
        <Ticket
          stub={
            <>
              <h2 id={titleId} className="font-display text-2xl font-extrabold tracking-tight">
                Book tickets for {event.name}
              </h2>
              <p className="mt-1 text-ink-muted">
                {event.venue}, {date.full} at {date.time}
              </p>
            </>
          }
        >
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <FormAlert message={errors.form} />
            <TextField
              ref={quantityRef}
              label="Number of tickets"
              type="number"
              min={1}
              max={event.seatsAvailable}
              step={1}
              inputMode="numeric"
              value={quantity}
              error={errors.fields.tickets}
              onChange={(changeEvent) => {
                setQuantity(changeEvent.target.value);
                setErrors(NO_ERRORS);
              }}
            />
            <p className="flex items-baseline justify-between border-t border-line pt-4">
              <span className="text-ink-muted">Total</span>
              <span className="font-display text-2xl font-extrabold">{total}</span>
            </p>
            <div className="flex gap-2">
              <Button type="submit" disabled={submitting} className="flex-1">
                {submitting ? 'Booking…' : 'Book tickets'}
              </Button>
              <Button variant="ghost" onClick={onClose}>
                Cancel
              </Button>
            </div>
          </form>
        </Ticket>
      </div>
    </div>
  );
}
