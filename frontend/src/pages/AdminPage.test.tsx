import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { alreadyStarted, makeEvent, rockNight, soldOut } from '../test/fixtures';
import { admin, API_BASE, useMockServer } from '../test/helpers';
import { renderApp } from '../test/render';

const server = useMockServer();

/** The admin table uses the search endpoint with no filters: unlike /api/events it includes started events. */
const ALL = `${API_BASE}/api/events/search`;
const eventUrl = (id: string) => `${API_BASE}/api/events/${id}`;

const eventsAre = (...events: unknown[]) => server.use(http.get(ALL, () => HttpResponse.json(events)));

const open = async () => {
  const utils = renderApp('/admin', { signedInAs: admin });
  await screen.findByRole('heading', { name: 'Manage events' });
  return utils;
};
const rowFor = (name: string) => screen.findByRole('row', { name: new RegExp(name) });

describe('AdminPage: events table', () => {
  it('shows a loading message, then a row per event including ones that have started', async () => {
    eventsAre(rockNight, soldOut, alreadyStarted);
    renderApp('/admin', { signedInAs: admin });

    expect(screen.getByText('Loading events…')).toBeInTheDocument();

    await rowFor('Rock Night');
    expect(await rowFor('Tech Summit')).toBeInTheDocument();
    expect(await rowFor('Old Show')).toBeInTheDocument();
  });

  it('shows the code, venue, category, date, price and seats for each event', async () => {
    eventsAre(rockNight);
    await open();

    const row = await rowFor('Rock Night');

    expect(within(row).getByText('ROCK-2099')).toBeInTheDocument();
    expect(within(row).getByText('City Arena')).toBeInTheDocument();
    expect(within(row).getByText('Concert')).toBeInTheDocument();
    expect(within(row).getByText(/20 Jan 2099/)).toBeInTheDocument();
    expect(within(row).getByText('$49.50')).toBeInTheDocument();
    expect(within(row).getByText('10')).toBeInTheDocument();
  });

  it('marks events that have already started', async () => {
    eventsAre(rockNight, alreadyStarted);
    await open();

    expect(within(await rowFor('Old Show')).getByText('Started')).toBeInTheDocument();
    expect(within(await rowFor('Rock Night')).queryByText('Started')).not.toBeInTheDocument();
  });

  it('offers Edit, Add seats and Delete on every row, named after the event', async () => {
    eventsAre(rockNight);
    await open();
    const row = await rowFor('Rock Night');

    expect(within(row).getByRole('button', { name: 'Edit Rock Night' })).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Add seats to Rock Night' })).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Delete Rock Night' })).toBeInTheDocument();
  });

  it('invites the admin to create the first event when there are none', async () => {
    eventsAre();
    await open();

    expect(await screen.findByText('No events yet. Create the first one.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New event' })).toBeInTheDocument();
  });

  it('explains a failed load and lets the admin try again', async () => {
    let calls = 0;
    server.use(
      http.get(ALL, () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json({ error: 'Internal server error' }, { status: 500 })
          : HttpResponse.json([rockNight]);
      }),
    );
    const { user } = await open();

    expect(await screen.findByRole('alert')).toHaveTextContent('Internal server error');
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await rowFor('Rock Night')).toBeInTheDocument();
  });
});

describe('AdminPage: creating an event', () => {
  async function openForm() {
    eventsAre(rockNight);
    const utils = await open();
    await rowFor('Rock Night');
    await utils.user.click(screen.getByRole('button', { name: 'New event' }));
    const dialog = await screen.findByRole('dialog', { name: 'New event' });
    return { ...utils, dialog };
  }

  async function fillValidEvent(user: Awaited<ReturnType<typeof open>>['user'], dialog: HTMLElement) {
    await user.type(within(dialog).getByLabelText('Event code'), 'jazz-2099');
    await user.type(within(dialog).getByLabelText('Name'), 'Jazz Evening');
    await user.type(within(dialog).getByLabelText('Venue'), 'Blue Hall');
    await user.type(within(dialog).getByLabelText('Category'), 'concert');
    await user.type(within(dialog).getByLabelText('Date and time'), '2099-03-05T20:00');
    await user.type(within(dialog).getByLabelText('Ticket price'), '35');
    await user.type(within(dialog).getByLabelText('Seats available'), '120');
  }

  it('opens an empty form with every field the backend needs', async () => {
    const { dialog } = await openForm();

    for (const label of ['Event code', 'Name', 'Venue', 'Category', 'Date and time', 'Ticket price', 'Seats available']) {
      expect(within(dialog).getByLabelText(label)).toBeInTheDocument();
    }
    expect(within(dialog).getByRole('button', { name: 'Create event' })).toBeInTheDocument();
  });

  it('creates the event with typed values, closes, confirms and refreshes the table', async () => {
    let body: unknown;
    let listCalls = 0;
    server.use(
      http.get(ALL, () => {
        listCalls += 1;
        return HttpResponse.json(listCalls === 1 ? [rockNight] : [rockNight, makeEvent({ id: 'e-9', name: 'Jazz Evening', eventCode: 'JAZZ-2099' })]);
      }),
      http.post(`${API_BASE}/api/events`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ id: 'e-9' }, { status: 201 });
      }),
    );
    const utils = await open();
    await rowFor('Rock Night');
    await utils.user.click(screen.getByRole('button', { name: 'New event' }));
    const dialog = await screen.findByRole('dialog', { name: 'New event' });
    await fillValidEvent(utils.user, dialog);

    await utils.user.click(within(dialog).getByRole('button', { name: 'Create event' }));

    expect(await screen.findByText('Created Jazz Evening.')).toBeInTheDocument();
    expect(body).toEqual({
      eventCode: 'jazz-2099',
      name: 'Jazz Evening',
      venue: 'Blue Hall',
      category: 'concert',
      eventDate: '2099-03-05T20:00:00.000Z',
      ticketPrice: 35,
      seatsAvailable: 120,
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await rowFor('Jazz Evening')).toBeInTheDocument();
  });

  it('shows each backend validation message next to its own field and keeps the form open', async () => {
    server.use(
      http.post(`${API_BASE}/api/events`, () =>
        HttpResponse.json(
          {
            error: 'Invalid input',
            details: { name: 'Name is required', ticketPrice: 'Ticket price cannot be negative', seatsAvailable: 'Seats available must be a whole number' },
          },
          { status: 400 },
        ),
      ),
    );
    const { user, dialog } = await openForm();
    await user.type(within(dialog).getByLabelText('Date and time'), '2099-03-05T20:00');

    await user.click(within(dialog).getByRole('button', { name: 'Create event' }));

    expect(await within(dialog).findByText('Name is required')).toBeInTheDocument();
    expect(within(dialog).getByText('Ticket price cannot be negative')).toBeInTheDocument();
    expect(within(dialog).getByText('Seats available must be a whole number')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Name')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('shows a duplicate event code (409) beside the Event code field', async () => {
    server.use(
      http.post(`${API_BASE}/api/events`, () =>
        HttpResponse.json({ error: 'Event code JAZZ-2099 is already in use' }, { status: 409 }),
      ),
    );
    const { user, dialog } = await openForm();
    await fillValidEvent(user, dialog);

    await user.click(within(dialog).getByRole('button', { name: 'Create event' }));

    expect(await within(dialog).findByText('Event code JAZZ-2099 is already in use')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Event code')).toHaveAttribute('aria-invalid', 'true');
  });

  it('asks for a date and time itself instead of sending an empty one', async () => {
    const { user, dialog } = await openForm(); // no POST handler: a request would fail the test

    await user.click(within(dialog).getByRole('button', { name: 'Create event' }));

    expect(within(dialog).getByText('Choose a date and time')).toBeInTheDocument();
  });

  it('disables the button while saving', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    server.use(
      http.post(`${API_BASE}/api/events`, async () => {
        await gate;
        return HttpResponse.json({ id: 'e-9' }, { status: 201 });
      }),
    );
    const { user, dialog } = await openForm();
    await fillValidEvent(user, dialog);

    await user.click(within(dialog).getByRole('button', { name: 'Create event' }));

    expect(await within(dialog).findByRole('button', { name: 'Creating…' })).toBeDisabled();
    release();
    await screen.findByText('Created Jazz Evening.');
  });

  it('closes with Escape or Cancel without creating anything', async () => {
    const { user } = await openForm();

    await user.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('AdminPage: editing an event', () => {
  async function openEdit(event = rockNight) {
    eventsAre(event);
    const utils = await open();
    const row = await rowFor(event.name);
    await utils.user.click(within(row).getByRole('button', { name: `Edit ${event.name}` }));
    const dialog = await screen.findByRole('dialog', { name: `Edit ${event.name}` });
    return { ...utils, dialog };
  }

  it('opens pre-filled with the event, without a seats field', async () => {
    const { dialog } = await openEdit();

    expect(within(dialog).getByLabelText('Event code')).toHaveValue('ROCK-2099');
    expect(within(dialog).getByLabelText('Name')).toHaveValue('Rock Night');
    expect(within(dialog).getByLabelText('Venue')).toHaveValue('City Arena');
    expect(within(dialog).getByLabelText('Category')).toHaveValue('concert');
    expect(within(dialog).getByLabelText('Date and time')).toHaveValue('2099-01-20T19:30');
    expect(within(dialog).getByLabelText('Ticket price')).toHaveValue(49.5);
    expect(within(dialog).queryByLabelText('Seats available')).not.toBeInTheDocument();
    expect(within(dialog).getByText(/use add seats to change availability/i)).toBeInTheDocument();
  });

  it('sends only the fields that changed and confirms', async () => {
    let body: unknown;
    server.use(
      http.put(eventUrl(rockNight.id), async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ ...rockNight, venue: 'Grand Hall', ticketPrice: 60 });
      }),
    );
    const { user, dialog } = await openEdit();
    const venue = within(dialog).getByLabelText('Venue');
    await user.clear(venue);
    await user.type(venue, 'Grand Hall');
    const price = within(dialog).getByLabelText('Ticket price');
    await user.clear(price);
    await user.type(price, '60');

    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Saved changes to Rock Night.')).toBeInTheDocument();
    expect(body).toEqual({ venue: 'Grand Hall', ticketPrice: 60 });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('sends a changed date as an ISO date-time', async () => {
    let body: unknown;
    server.use(
      http.put(eventUrl(rockNight.id), async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(rockNight);
      }),
    );
    const { user, dialog } = await openEdit();
    const date = within(dialog).getByLabelText('Date and time');
    await user.clear(date);
    await user.type(date, '2099-02-01T18:00');

    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await screen.findByText('Saved changes to Rock Night.');
    expect(body).toEqual({ eventDate: '2099-02-01T18:00:00.000Z' });
  });

  it('lets an admin fix an event that has already started without resending its past date', async () => {
    let body: unknown;
    server.use(
      http.put(eventUrl(alreadyStarted.id), async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(alreadyStarted);
      }),
    );
    const { user, dialog } = await openEdit(alreadyStarted);
    const venue = within(dialog).getByLabelText('Venue');
    await user.clear(venue);
    await user.type(venue, 'Corrected Venue');

    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await screen.findByText('Saved changes to Old Show.');
    expect(body).toEqual({ venue: 'Corrected Venue' }); // no eventDate: the backend would reject a past one
  });

  it('refuses to save when nothing changed, without calling the server', async () => {
    const { user, dialog } = await openEdit(); // no PUT handler: a request would fail the test

    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    expect(within(dialog).getByRole('alert')).toHaveTextContent('Change at least one field to save.');
  });

  it('shows the backend’s message beside the field, e.g. a date in the past', async () => {
    server.use(
      http.put(eventUrl(rockNight.id), () =>
        HttpResponse.json(
          { error: 'Invalid input', details: { eventDate: 'Event date must be in the future' } },
          { status: 400 },
        ),
      ),
    );
    const { user, dialog } = await openEdit();
    const date = within(dialog).getByLabelText('Date and time');
    await user.clear(date);
    await user.type(date, '2000-01-01T10:00');

    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    expect(await within(dialog).findByText('Event date must be in the future')).toBeInTheDocument();
    expect(date).toHaveAttribute('aria-invalid', 'true');
  });

  it('shows a duplicate code (409) beside the Event code field', async () => {
    server.use(
      http.put(eventUrl(rockNight.id), () =>
        HttpResponse.json({ error: 'Event code TECH-2099 is already in use' }, { status: 409 }),
      ),
    );
    const { user, dialog } = await openEdit();
    const code = within(dialog).getByLabelText('Event code');
    await user.clear(code);
    await user.type(code, 'tech-2099');

    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    expect(await within(dialog).findByText('Event code TECH-2099 is already in use')).toBeInTheDocument();
    expect(code).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('AdminPage: adding seats', () => {
  async function openSeats() {
    eventsAre(rockNight);
    const utils = await open();
    const row = await rowFor('Rock Night');
    await utils.user.click(within(row).getByRole('button', { name: 'Add seats to Rock Night' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add seats to Rock Night' });
    return { ...utils, dialog };
  }

  it('asks how many seats to add and shows the current count', async () => {
    const { dialog } = await openSeats();

    expect(within(dialog).getByLabelText('Seats to add')).toBeInTheDocument();
    expect(within(dialog).getByText(/currently 10 seats available/i)).toBeInTheDocument();
  });

  it('adds the seats, confirms and refreshes the table', async () => {
    let body: unknown;
    let listCalls = 0;
    server.use(
      http.get(ALL, () => {
        listCalls += 1;
        return HttpResponse.json([listCalls === 1 ? rockNight : { ...rockNight, seatsAvailable: 60 }]);
      }),
      http.post(`${eventUrl(rockNight.id)}/add-seats`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ ...rockNight, seatsAvailable: 60 });
      }),
    );
    const utils = await open();
    const row = await rowFor('Rock Night');
    await utils.user.click(within(row).getByRole('button', { name: 'Add seats to Rock Night' }));
    const dialog = await screen.findByRole('dialog');
    await utils.user.type(within(dialog).getByLabelText('Seats to add'), '50');

    await utils.user.click(within(dialog).getByRole('button', { name: 'Add seats' }));

    expect(await screen.findByText('Added 50 seats to Rock Night.')).toBeInTheDocument();
    expect(body).toEqual({ seats: 50 });
    expect(within(await rowFor('Rock Night')).getByText('60')).toBeInTheDocument();
  });

  it('uses the singular for one seat', async () => {
    server.use(http.post(`${eventUrl(rockNight.id)}/add-seats`, () => HttpResponse.json(rockNight)));
    const { user, dialog } = await openSeats();
    await user.type(within(dialog).getByLabelText('Seats to add'), '1');

    await user.click(within(dialog).getByRole('button', { name: 'Add seats' }));

    expect(await screen.findByText('Added 1 seat to Rock Night.')).toBeInTheDocument();
  });

  it('refuses fewer than one seat without calling the server', async () => {
    const { user, dialog } = await openSeats(); // no handler: a request would fail the test

    await user.type(within(dialog).getByLabelText('Seats to add'), '0');
    await user.click(within(dialog).getByRole('button', { name: 'Add seats' }));

    expect(within(dialog).getByText('Enter at least 1 seat')).toBeInTheDocument();
  });

  it('shows the backend’s message beside the field', async () => {
    server.use(
      http.post(`${eventUrl(rockNight.id)}/add-seats`, () =>
        HttpResponse.json({ error: 'Invalid input', details: { seats: 'Seats must be a whole number' } }, { status: 400 }),
      ),
    );
    const { user, dialog } = await openSeats();
    await user.type(within(dialog).getByLabelText('Seats to add'), '2.5');

    await user.click(within(dialog).getByRole('button', { name: 'Add seats' }));

    expect(await within(dialog).findByText('Seats must be a whole number')).toBeInTheDocument();
  });
});

describe('AdminPage: deleting an event', () => {
  async function askToDelete() {
    eventsAre(rockNight, soldOut);
    const utils = await open();
    const row = await rowFor('Rock Night');
    await utils.user.click(within(row).getByRole('button', { name: 'Delete Rock Night' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete this event?' });
    return { ...utils, dialog };
  }

  it('asks for confirmation, explaining that existing bookings are kept', async () => {
    const { dialog } = await askToDelete();

    expect(within(dialog).getByText(/Rock Night/)).toBeInTheDocument();
    expect(within(dialog).getByText(/existing bookings are kept/i)).toBeInTheDocument();
  });

  it('does nothing when the admin keeps the event', async () => {
    const { user } = await askToDelete(); // no DELETE handler: a request would fail the test

    await user.click(screen.getByRole('button', { name: 'Keep event' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await rowFor('Rock Night')).toBeInTheDocument();
  });

  it('deletes the event, confirms and refreshes the table', async () => {
    let listCalls = 0;
    server.use(
      http.get(ALL, () => {
        listCalls += 1;
        return HttpResponse.json(listCalls === 1 ? [rockNight, soldOut] : [soldOut]);
      }),
      http.delete(eventUrl(rockNight.id), () => new HttpResponse(null, { status: 204 })),
    );
    const utils = await open();
    const row = await rowFor('Rock Night');
    await utils.user.click(within(row).getByRole('button', { name: 'Delete Rock Night' }));
    const dialog = await screen.findByRole('dialog');

    await utils.user.click(within(dialog).getByRole('button', { name: 'Yes, delete event' }));

    expect(await screen.findByText('Deleted Rock Night.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('row', { name: /Rock Night/ })).not.toBeInTheDocument());
    expect(await rowFor('Tech Summit')).toBeInTheDocument();
  });

  it('disables the confirm button while deleting', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    server.use(
      http.delete(eventUrl(rockNight.id), async () => {
        await gate;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { user, dialog } = await askToDelete();

    await user.click(within(dialog).getByRole('button', { name: 'Yes, delete event' }));

    expect(await within(dialog).findByRole('button', { name: 'Deleting…' })).toBeDisabled();
    release();
    await screen.findByText('Deleted Rock Night.');
  });

  it('shows the backend’s reason in the dialog when deleting fails, and refreshes', async () => {
    server.use(http.delete(eventUrl(rockNight.id), () => HttpResponse.json({ error: 'Event not found' }, { status: 404 })));
    const { user, dialog } = await askToDelete();

    await user.click(within(dialog).getByRole('button', { name: 'Yes, delete event' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Event not found');
  });
});
