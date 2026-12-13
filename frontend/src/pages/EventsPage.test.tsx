import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { alreadyStarted, makeEvent, rockNight, soldOut } from '../test/fixtures';
import { API_BASE, jane, useMockServer } from '../test/helpers';
import { renderApp } from '../test/render';

const server = useMockServer();

const LIST = `${API_BASE}/api/events`;
const SEARCH = `${API_BASE}/api/events/search`;

/** Serves the given events from GET /api/events. */
const listReturns = (...events: unknown[]) => server.use(http.get(LIST, () => HttpResponse.json(events)));

const card = (name: string) => screen.getByRole('article', { name });
const openPage = async () => {
  const utils = renderApp('/', { signedInAs: jane });
  await screen.findByRole('heading', { name: 'Upcoming events' });
  return utils;
};

describe('EventsPage: loading and listing', () => {
  it('shows a loading message, then one ticket card per upcoming event', async () => {
    listReturns(rockNight, soldOut);
    renderApp('/', { signedInAs: jane });

    expect(screen.getByText('Loading events…')).toBeInTheDocument();

    expect(await screen.findByRole('article', { name: 'Rock Night' })).toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'Tech Summit' })).toBeInTheDocument();
    expect(screen.queryByText('Loading events…')).not.toBeInTheDocument();
  });

  it('shows the venue, category, formatted price and date on each card', async () => {
    listReturns(rockNight);
    await openPage();

    const rock = await screen.findByRole('article', { name: 'Rock Night' });

    expect(within(rock).getByText('City Arena')).toBeInTheDocument();
    expect(within(rock).getByText('Concert')).toBeInTheDocument();
    expect(within(rock).getByText('$49.50')).toBeInTheDocument();
    expect(within(rock).getByText('Jan')).toBeInTheDocument();
    expect(within(rock).getByText('20')).toBeInTheDocument();
    expect(within(rock).getByText(/7:30\sPM/)).toBeInTheDocument();
  });

  it('shows a free event as "Free"', async () => {
    listReturns(makeEvent({ ticketPrice: 0 }));
    await openPage();

    expect(within(await screen.findByRole('article', { name: 'Rock Night' })).getByText('Free')).toBeInTheDocument();
  });

  it('requests the list with the signed-in user’s token', async () => {
    let header: string | null = null;
    server.use(
      http.get(LIST, ({ request }) => {
        header = request.headers.get('authorization');
        return HttpResponse.json([rockNight]);
      }),
    );
    await openPage();
    await screen.findByRole('article', { name: 'Rock Night' });

    expect(header).toMatch(/^Bearer .+/);
  });

  it('invites the user back later when there are no upcoming events', async () => {
    listReturns();
    await openPage();

    expect(await screen.findByText('No upcoming events yet.')).toBeInTheDocument();
  });

  it('explains a failed load and lets the user try again', async () => {
    let calls = 0;
    server.use(
      http.get(LIST, () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json({ error: 'Internal server error' }, { status: 500 })
          : HttpResponse.json([rockNight]);
      }),
    );
    const { user } = await openPage();

    expect(await screen.findByRole('alert')).toHaveTextContent('Internal server error');
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('article', { name: 'Rock Night' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('EventsPage: availability', () => {
  it('enables Book for an event with seats that has not started', async () => {
    listReturns(rockNight);
    await openPage();

    const rock = await screen.findByRole('article', { name: 'Rock Night' });

    expect(within(rock).getByRole('button', { name: 'Book' })).toBeEnabled();
    expect(within(rock).getByText('10 seats left')).toBeInTheDocument();
  });

  it('disables Book and says "Sold out" when no seats remain', async () => {
    listReturns(soldOut);
    await openPage();

    const tech = await screen.findByRole('article', { name: 'Tech Summit' });

    expect(within(tech).getByRole('button', { name: 'Book' })).toBeDisabled();
    expect(within(tech).getByText('Sold out')).toBeInTheDocument();
  });

  it('disables Book and says "Started" for an event that has already started', async () => {
    server.use(http.get(SEARCH, () => HttpResponse.json([alreadyStarted])));
    const { user } = await openPage();
    await user.type(screen.getByLabelText('Name'), 'old');
    await user.click(screen.getByRole('button', { name: 'Search' }));

    const old = await screen.findByRole('article', { name: 'Old Show' });

    expect(within(old).getByRole('button', { name: 'Book' })).toBeDisabled();
    expect(within(old).getByText('Started')).toBeInTheDocument();
  });

  it('says "1 seat left" in the singular', async () => {
    listReturns(makeEvent({ seatsAvailable: 1 }));
    await openPage();

    expect(await screen.findByText('1 seat left')).toBeInTheDocument();
  });
});

describe('EventsPage: search and filters', () => {
  async function openWithEvents() {
    listReturns(rockNight, soldOut);
    const utils = await openPage();
    await screen.findByRole('article', { name: 'Rock Night' });
    return utils;
  }

  it('offers labelled filters for name, venue, category, date range and price range', async () => {
    await openWithEvents();
    const form = screen.getByRole('form', { name: 'Filter events' });

    for (const label of ['Name', 'Venue', 'Category', 'From', 'To', 'Min price', 'Max price']) {
      expect(within(form).getByLabelText(label)).toBeInTheDocument();
    }
    expect(within(form).getByRole('button', { name: 'Search' })).toBeInTheDocument();
  });

  it('sends every filled-in filter to the search endpoint and shows the results with a count', async () => {
    let params: URLSearchParams | null = null;
    server.use(
      http.get(SEARCH, ({ request }) => {
        params = new URL(request.url).searchParams;
        return HttpResponse.json([rockNight]);
      }),
    );
    const { user } = await openWithEvents();

    await user.type(screen.getByLabelText('Name'), 'rock');
    await user.type(screen.getByLabelText('Venue'), 'arena');
    await user.selectOptions(screen.getByLabelText('Category'), 'concert');
    await user.type(screen.getByLabelText('From'), '2099-01-01');
    await user.type(screen.getByLabelText('To'), '2099-12-31');
    await user.type(screen.getByLabelText('Min price'), '10');
    await user.type(screen.getByLabelText('Max price'), '60');
    await user.click(screen.getByRole('button', { name: 'Search' }));

    expect(await screen.findByText('1 event found')).toBeInTheDocument();
    expect(Object.fromEntries(params!)).toEqual({
      name: 'rock',
      venue: 'arena',
      category: 'concert',
      dateFrom: '2099-01-01',
      dateTo: '2099-12-31',
      minPrice: '10',
      maxPrice: '60',
    });
    expect(screen.queryByRole('article', { name: 'Tech Summit' })).not.toBeInTheDocument();
  });

  it('submitting empty filters shows the upcoming list again instead of searching', async () => {
    const { user } = await openWithEvents();

    await user.click(screen.getByRole('button', { name: 'Search' }));

    expect(await screen.findByRole('article', { name: 'Tech Summit' })).toBeInTheDocument();
    expect(screen.queryByText(/events? found/)).not.toBeInTheDocument();
  });

  it('tells the user when nothing matches and offers to clear the filters', async () => {
    server.use(http.get(SEARCH, () => HttpResponse.json([])));
    const { user } = await openWithEvents();

    await user.type(screen.getByLabelText('Name'), 'zzz');
    await user.click(screen.getByRole('button', { name: 'Search' }));

    expect(await screen.findByText('No events match your filters.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));

    expect(await screen.findByRole('article', { name: 'Rock Night' })).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveValue('');
  });

  it('Clear resets the fields and returns to the upcoming list', async () => {
    server.use(http.get(SEARCH, () => HttpResponse.json([rockNight])));
    const { user } = await openWithEvents();
    await user.type(screen.getByLabelText('Name'), 'rock');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await screen.findByText('1 event found');

    await user.click(screen.getByRole('button', { name: 'Clear' }));

    expect(await screen.findByRole('article', { name: 'Tech Summit' })).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveValue('');
    expect(screen.queryByText('1 event found')).not.toBeInTheDocument();
  });

  it('shows the backend’s message next to the field it rejected', async () => {
    server.use(
      http.get(SEARCH, () =>
        HttpResponse.json(
          { error: 'Invalid input', details: { minPrice: 'Minimum price cannot be greater than maximum price' } },
          { status: 400 },
        ),
      ),
    );
    const { user } = await openWithEvents();

    await user.type(screen.getByLabelText('Min price'), '100');
    await user.type(screen.getByLabelText('Max price'), '10');
    await user.click(screen.getByRole('button', { name: 'Search' }));

    expect(await screen.findByText('Minimum price cannot be greater than maximum price')).toBeInTheDocument();
    expect(screen.getByLabelText('Min price')).toHaveAttribute('aria-invalid', 'true');
  });

  it('keeps showing the previous events when the backend rejects a filter', async () => {
    server.use(
      http.get(SEARCH, () =>
        HttpResponse.json({ error: 'Invalid input', details: { minPrice: 'Not a number' } }, { status: 400 }),
      ),
    );
    const { user } = await openWithEvents();

    await user.type(screen.getByLabelText('Min price'), '5');
    await user.click(screen.getByRole('button', { name: 'Search' }));

    await screen.findByText('Not a number');
    expect(screen.getByRole('article', { name: 'Rock Night' })).toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'Tech Summit' })).toBeInTheDocument();
    expect(screen.queryByText('No upcoming events yet.')).not.toBeInTheDocument();
  });
});

describe('EventsPage: booking tickets', () => {
  async function openBooking() {
    listReturns(rockNight);
    const utils = await openPage();
    const rock = await screen.findByRole('article', { name: 'Rock Night' });
    await utils.user.click(within(rock).getByRole('button', { name: 'Book' }));
    const dialog = await screen.findByRole('dialog', { name: 'Book tickets for Rock Night' });
    return { ...utils, dialog };
  }

  it('opens a dialog starting at one ticket, limited to the seats available, with the total price', async () => {
    const { dialog } = await openBooking();
    const quantity = within(dialog).getByLabelText('Number of tickets');

    expect(quantity).toHaveValue(1);
    expect(quantity).toHaveAttribute('min', '1');
    expect(quantity).toHaveAttribute('max', '10');
    expect(within(dialog).getByText('$49.50')).toBeInTheDocument();
    expect(quantity).toHaveFocus();
  });

  it('updates the total as the number of tickets changes', async () => {
    const { user, dialog } = await openBooking();
    const quantity = within(dialog).getByLabelText('Number of tickets');

    await user.clear(quantity);
    await user.type(quantity, '3');

    expect(within(dialog).getByText('$148.50')).toBeInTheDocument();
  });

  it('books the tickets, closes the dialog, confirms, and refreshes the seat count', async () => {
    let body: unknown;
    let listCalls = 0;
    server.use(
      http.get(LIST, () => {
        listCalls += 1;
        return HttpResponse.json([listCalls === 1 ? rockNight : { ...rockNight, seatsAvailable: 7 }]);
      }),
      http.post(`${API_BASE}/api/events/${rockNight.id}/book`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ id: 'b-1', tickets: 3 }, { status: 201 });
      }),
    );
    const utils = await openPage();
    const rock = await screen.findByRole('article', { name: 'Rock Night' });
    await utils.user.click(within(rock).getByRole('button', { name: 'Book' }));
    const dialog = await screen.findByRole('dialog');
    const quantity = within(dialog).getByLabelText('Number of tickets');
    await utils.user.clear(quantity);
    await utils.user.type(quantity, '3');

    await utils.user.click(within(dialog).getByRole('button', { name: 'Book tickets' }));

    expect(await screen.findByText('Booked 3 tickets for Rock Night.')).toBeInTheDocument();
    expect(body).toEqual({ tickets: 3 });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View my bookings' })).toHaveAttribute('href', '/bookings');
    expect(await screen.findByText('7 seats left')).toBeInTheDocument();
  });

  it('uses the singular for a single ticket', async () => {
    server.use(
      http.post(`${API_BASE}/api/events/${rockNight.id}/book`, () => HttpResponse.json({ id: 'b-1' }, { status: 201 })),
    );
    const { user, dialog } = await openBooking();

    await user.click(within(dialog).getByRole('button', { name: 'Book tickets' }));

    expect(await screen.findByText('Booked 1 ticket for Rock Night.')).toBeInTheDocument();
  });

  it('disables the button while the booking is in flight', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    server.use(
      http.post(`${API_BASE}/api/events/${rockNight.id}/book`, async () => {
        await gate;
        return HttpResponse.json({ id: 'b-1' }, { status: 201 });
      }),
    );
    const { user, dialog } = await openBooking();

    await user.click(within(dialog).getByRole('button', { name: 'Book tickets' }));

    expect(await within(dialog).findByRole('button', { name: 'Booking…' })).toBeDisabled();
    release();
    await screen.findByText('Booked 1 ticket for Rock Night.');
  });

  it('refuses a ticket count below one without calling the server', async () => {
    const { user, dialog } = await openBooking(); // no booking handler: a request would fail the test
    const quantity = within(dialog).getByLabelText('Number of tickets');

    await user.clear(quantity);
    await user.type(quantity, '0');
    await user.click(within(dialog).getByRole('button', { name: 'Book tickets' }));

    expect(within(dialog).getByText('Choose at least 1 ticket')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('keeps the dialog open with the backend’s message when too many tickets are requested, and refreshes the seats', async () => {
    let listCalls = 0;
    server.use(
      http.get(LIST, () => {
        listCalls += 1;
        return HttpResponse.json([listCalls === 1 ? rockNight : { ...rockNight, seatsAvailable: 3 }]);
      }),
      http.post(`${API_BASE}/api/events/${rockNight.id}/book`, () =>
        HttpResponse.json({ error: 'Invalid input', details: { tickets: 'Only 3 seats available' } }, { status: 400 }),
      ),
    );
    const utils = await openPage();
    const rock = await screen.findByRole('article', { name: 'Rock Night' });
    await utils.user.click(within(rock).getByRole('button', { name: 'Book' }));
    const dialog = await screen.findByRole('dialog');

    await utils.user.click(within(dialog).getByRole('button', { name: 'Book tickets' }));

    expect(await within(dialog).findByText('Only 3 seats available')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Number of tickets')).toHaveAttribute('aria-invalid', 'true');
    expect(await screen.findByText('3 seats left')).toBeInTheDocument();
  });

  it('shows a form-level message when the event has started in the meantime', async () => {
    server.use(
      http.post(`${API_BASE}/api/events/${rockNight.id}/book`, () =>
        HttpResponse.json({ error: 'This event has already started and can no longer be booked' }, { status: 409 }),
      ),
    );
    const { user, dialog } = await openBooking();

    await user.click(within(dialog).getByRole('button', { name: 'Book tickets' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('already started');
    expect(within(dialog).getByRole('button', { name: 'Book tickets' })).toBeEnabled();
  });

  it('closes with Cancel or Escape without booking, and returns focus to the Book button', async () => {
    const { user } = await openBooking();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const book = within(screen.getByRole('article', { name: 'Rock Night' })).getByRole('button', { name: 'Book' });
    expect(book).toHaveFocus();

    await user.click(book);
    await screen.findByRole('dialog');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(book).toHaveFocus();
  });

  it('starts from one ticket again each time the dialog is opened', async () => {
    const { user, dialog } = await openBooking();
    const quantity = within(dialog).getByLabelText('Number of tickets');
    await user.clear(quantity);
    await user.type(quantity, '4');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    await user.click(within(screen.getByRole('article', { name: 'Rock Night' })).getByRole('button', { name: 'Book' }));

    expect(within(await screen.findByRole('dialog')).getByLabelText('Number of tickets')).toHaveValue(1);
  });
});
