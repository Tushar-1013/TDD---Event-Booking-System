import { FormEvent, useId, useRef, useState } from 'react';
import { ApiError } from '../api/client';
import type { EventItem } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { FormErrors, NO_ERRORS, toFormErrors, withoutFieldError } from '../forms';
import { fromDateTimeLocal, toDateTimeLocal } from '../lib/datetime';
import { Button } from './Button';
import { FormAlert } from './FormAlert';
import { Modal } from './Modal';
import { TextField } from './TextField';
import { Ticket } from './Ticket';

interface EventFormDialogProps {
  /** The event being edited, or null to create a new one. */
  event: EventItem | null;
  onClose: () => void;
  /** Called with a confirmation message after the backend accepted the change. */
  onSaved: (message: string) => void;
}

interface FormValues {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  eventDate: string; // datetime-local value, local time
  ticketPrice: string;
  seatsAvailable: string;
}

const CATEGORY_SUGGESTIONS = ['concert', 'conference', 'sports', 'theatre'];

function initialValues(event: EventItem | null): FormValues {
  if (!event) {
    return { eventCode: '', name: '', venue: '', category: '', eventDate: '', ticketPrice: '', seatsAvailable: '' };
  }
  return {
    eventCode: event.eventCode,
    name: event.name,
    venue: event.venue,
    category: event.category,
    eventDate: toDateTimeLocal(event.eventDate),
    ticketPrice: String(event.ticketPrice),
    seatsAvailable: '',
  };
}

/** Blank becomes null so the backend reports "must be a number" instead of silently using 0. */
const toNumber = (text: string): number | null => (text.trim() === '' ? null : Number(text));

/** Create or edit an event. Seats are only set on creation; afterwards they change via "Add seats". */
export function EventFormDialog({ event, onClose, onSaved }: EventFormDialogProps) {
  const { api } = useAuth();
  const titleId = useId();
  const firstFieldRef = useRef<HTMLInputElement>(null);
  const isEdit = event !== null;
  const [values, setValues] = useState<FormValues>(() => initialValues(event));
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<FormErrors>(NO_ERRORS);

  function field(name: keyof FormValues) {
    return {
      value: values[name],
      error: errors.fields[name],
      onChange: (changeEvent: { target: { value: string } }) => {
        setValues((current) => ({ ...current, [name]: changeEvent.target.value }));
        setErrors((current) => withoutFieldError(current, name));
      },
    };
  }

  /** Only what the admin changed: resending an unchanged past date would make the backend reject the edit. */
  function changedFields(original: EventItem) {
    const changes: Record<string, unknown> = {};
    if (values.eventCode.trim() !== original.eventCode) changes.eventCode = values.eventCode.trim();
    if (values.name.trim() !== original.name) changes.name = values.name.trim();
    if (values.venue.trim() !== original.venue) changes.venue = values.venue.trim();
    if (values.category.trim() !== original.category) changes.category = values.category.trim();
    if (values.eventDate !== toDateTimeLocal(original.eventDate)) {
      changes.eventDate = fromDateTimeLocal(values.eventDate);
    }
    if (toNumber(values.ticketPrice) !== original.ticketPrice) changes.ticketPrice = toNumber(values.ticketPrice);
    return changes;
  }

  async function handleSubmit(submitEvent: FormEvent) {
    submitEvent.preventDefault();

    if (values.eventDate === '') {
      setErrors({ fields: { eventDate: 'Choose a date and time' }, form: null });
      return;
    }

    setErrors(NO_ERRORS);
    try {
      if (event) {
        const changes = changedFields(event);
        if (Object.keys(changes).length === 0) {
          setErrors({ fields: {}, form: 'Change at least one field to save.' });
          return;
        }
        setSubmitting(true);
        await api.put(`/api/events/${event.id}`, changes);
        onSaved(`Saved changes to ${event.name}.`);
      } else {
        setSubmitting(true);
        await api.post('/api/events', {
          eventCode: values.eventCode.trim(),
          name: values.name.trim(),
          venue: values.venue.trim(),
          category: values.category.trim(),
          eventDate: fromDateTimeLocal(values.eventDate),
          ticketPrice: toNumber(values.ticketPrice),
          seatsAvailable: toNumber(values.seatsAvailable),
        });
        onSaved(`Created ${values.name.trim()}.`);
      }
    } catch (error) {
      // A duplicate event code (409) is about one input, so show it there.
      setErrors(
        error instanceof ApiError && error.status === 409 && !error.details
          ? { fields: { eventCode: error.message }, form: null }
          : toFormErrors(error),
      );
      setSubmitting(false);
    }
  }

  return (
    <Modal titleId={titleId} onClose={onClose} initialFocus={firstFieldRef} wide>
      <Ticket
        stub={
          <h2 id={titleId} className="font-display text-2xl font-extrabold tracking-tight">
            {isEdit ? `Edit ${event.name}` : 'New event'}
          </h2>
        }
      >
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <FormAlert message={errors.form} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField ref={firstFieldRef} label="Event code" {...field('eventCode')} />
            <TextField label="Name" {...field('name')} />
            <TextField label="Venue" {...field('venue')} />
            <TextField label="Category" list="event-categories" {...field('category')} />
            <TextField label="Date and time" type="datetime-local" {...field('eventDate')} />
            <TextField label="Ticket price" type="number" min={0} step="0.01" inputMode="decimal" {...field('ticketPrice')} />
            {isEdit ? (
              <p className="self-end pb-2 text-sm text-ink-muted">Use Add seats to change availability.</p>
            ) : (
              <TextField label="Seats available" type="number" min={0} step={1} inputMode="numeric" {...field('seatsAvailable')} />
            )}
          </div>
          <datalist id="event-categories">
            {CATEGORY_SUGGESTIONS.map((category) => (
              <option key={category} value={category} />
            ))}
          </datalist>
          <div className="flex gap-2 pt-2">
            <Button type="submit" disabled={submitting} className="flex-1">
              {submitting ? (isEdit ? 'Saving…' : 'Creating…') : isEdit ? 'Save changes' : 'Create event'}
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
