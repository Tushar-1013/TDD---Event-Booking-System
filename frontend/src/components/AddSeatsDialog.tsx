import { FormEvent, useId, useRef, useState } from 'react';
import type { EventItem } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { FormErrors, NO_ERRORS, toFormErrors } from '../forms';
import { Button } from './Button';
import { FormAlert } from './FormAlert';
import { Modal } from './Modal';
import { TextField } from './TextField';
import { Ticket } from './Ticket';

interface AddSeatsDialogProps {
  event: EventItem;
  onClose: () => void;
  /** Called with the number of seats the backend added. */
  onAdded: (seats: number) => void;
}

/** Raise an event's capacity. The backend adds atomically, so concurrent bookings are never lost. */
export function AddSeatsDialog({ event, onClose, onAdded }: AddSeatsDialogProps) {
  const { api } = useAuth();
  const titleId = useId();
  const seatsRef = useRef<HTMLInputElement>(null);
  const [seats, setSeats] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<FormErrors>(NO_ERRORS);

  async function handleSubmit(submitEvent: FormEvent) {
    submitEvent.preventDefault();
    const amount = Number(seats);
    if (seats.trim() === '' || amount < 1) {
      setErrors({ fields: { seats: 'Enter at least 1 seat' }, form: null });
      return;
    }
    setSubmitting(true);
    setErrors(NO_ERRORS);
    try {
      await api.post(`/api/events/${event.id}/add-seats`, { seats: amount });
      onAdded(amount);
    } catch (error) {
      setErrors(toFormErrors(error));
      setSubmitting(false);
    }
  }

  return (
    <Modal titleId={titleId} onClose={onClose} initialFocus={seatsRef}>
      <Ticket
        stub={
          <>
            <h2 id={titleId} className="font-display text-2xl font-extrabold tracking-tight">
              Add seats to {event.name}
            </h2>
            <p className="mt-1 text-ink-muted">
              Currently {event.seatsAvailable} {event.seatsAvailable === 1 ? 'seat' : 'seats'} available.
            </p>
          </>
        }
      >
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <FormAlert message={errors.form} />
          <TextField
            ref={seatsRef}
            label="Seats to add"
            type="number"
            min={1}
            step={1}
            inputMode="numeric"
            value={seats}
            error={errors.fields.seats}
            onChange={(changeEvent) => {
              setSeats(changeEvent.target.value);
              setErrors(NO_ERRORS);
            }}
          />
          <div className="flex gap-2">
            <Button type="submit" disabled={submitting} className="flex-1">
              {submitting ? 'Adding…' : 'Add seats'}
            </Button>
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
          </div>
        </form>
      </Ticket>
    </Modal>
  );
}
