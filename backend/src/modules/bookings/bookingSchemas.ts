import { z } from 'zod';

/** PostgreSQL INTEGER upper bound; anything larger would be a database error, not a rule. */
const MAX_TICKETS = 2_147_483_647;

export const bookTicketsSchema = z.object({
  tickets: z
    .number({ error: 'Tickets must be a number' })
    .int('Tickets must be a whole number')
    .min(1, 'Tickets must be at least 1')
    .max(MAX_TICKETS, 'Tickets is too large'),
});

/** Raw request shape for booking. */
export type BookTicketsInput = z.input<typeof bookTicketsSchema>;
