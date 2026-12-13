import { z } from 'zod';

/** numeric(10,2) holds up to 99,999,999.99. */
const MAX_PRICE = 99_999_999.99;
/** PostgreSQL INTEGER upper bound. */
const MAX_SEATS = 2_147_483_647;

const eventCode = z
  .string({ error: 'Event code is required' })
  .trim()
  .min(1, 'Event code is required')
  .max(50, 'Event code must be at most 50 characters')
  .transform((code) => code.toUpperCase());

const requiredText = (label: string, max: number) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(1, `${label} is required`)
    .max(max, `${label} must be at most ${max} characters`);

const category = requiredText('Category', 50).transform((value) => value.toLowerCase());

const eventDate = z
  .iso.datetime({ offset: true, error: 'Must be an ISO 8601 date-time, e.g. 2027-01-20T19:30:00Z' })
  .transform((value) => new Date(value));

const hasAtMostTwoDecimals = (value: number) =>
  Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;

const ticketPrice = z
  .number({ error: 'Ticket price must be a number' })
  .min(0, 'Ticket price cannot be negative')
  .max(MAX_PRICE, 'Ticket price is too large')
  .refine(hasAtMostTwoDecimals, 'Ticket price can have at most 2 decimal places');

const seatsAvailable = z
  .number({ error: 'Seats available must be a number' })
  .int('Seats available must be a whole number')
  .min(0, 'Seats available cannot be negative')
  .max(MAX_SEATS, 'Seats available is too large');

export const createEventSchema = z.object({
  eventCode,
  name: requiredText('Name', 200),
  venue: requiredText('Venue', 200),
  category,
  eventDate,
  ticketPrice,
  seatsAvailable,
});

/** Every field optional, but at least one required. `seatsAvailable` is deliberately absent. */
export const updateEventSchema = createEventSchema
  .omit({ seatsAvailable: true })
  .partial()
  .refine((changes) => Object.keys(changes).length > 0, 'At least one field must be provided');

export const addSeatsSchema = z.object({
  seats: z
    .number({ error: 'Seats must be a number' })
    .int('Seats must be a whole number')
    .min(1, 'Seats must be at least 1')
    .max(MAX_SEATS, 'Seats is too large'),
});

/** Raw request shapes (eventDate still an ISO string). */
export type CreateEventInput = z.input<typeof createEventSchema>;
export type UpdateEventInput = z.input<typeof updateEventSchema>;
export type AddSeatsInput = z.input<typeof addSeatsSchema>;
