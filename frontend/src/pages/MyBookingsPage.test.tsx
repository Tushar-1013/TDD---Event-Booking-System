import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { makeBooking } from '../test/fixtures';
import { API_BASE, jane, useMockServer } from '../test/helpers';
import { renderApp } from '../test/render';

const server = useMockServer();

const ME = `${API_BASE}/api/bookings/me`;
const cancelUrl = (id: string) => `${API_BASE}/api/bookings/${id}/cancel`;

const upcoming = makeBooking();
const cancelled = makeBooking({
  id: 'booking-2',
  tickets: 1,
  totalPrice: 200,
  status: 'cancelled',
  cancelledAt: '2026-12-14T09:00:00.000Z',
  cancellable: false,
  event: { ...makeBooking().event, id: 'event-2', name: 'Tech Summit', venue: 'Convention Center' },
});
const started = makeBooking({
  id: 'booking-3',
  tickets: 3,
  totalPrice: 90,
  cancellable: false,
  event: { ...makeBooking().event, id: 'event-3', name: 'Old Show', venue: 'Town Hall', eventDate: '2000-03-01T18:00:00.000Z' },
});

const bookingsAre = (...bookings: unknown[]) => server.use(http.get(ME, () => HttpResponse.json(bookings)));

const open = async () => {
  const utils = renderApp('/bookings', { signedInAs: jane });
  await screen.findByRole('heading', { name: 'My bookings' });
  return utils;
};
const card = (name: string) => screen.findByRole('article', { name });

describe('MyBookingsPage: listing', () => {
  it('shows a loading message, then one ticket per booking in the order the server returns', async () => {
    bookingsAre(upcoming, cancelled);
    renderApp('/bookings', { signedInAs: jane });

    expect(screen.getByText('Loading bookings…')).toBeInTheDocument();

    await card('Rock Night');
    const names = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(names).toEqual(['Rock Night', 'Tech Summit']);
  });

  it('shows the event, tickets, total price, booking date and status on each booking', async () => {
    bookingsAre(upcoming);
    await open();

    const rock = await card('Rock Night');

    expect(within(rock).getByText('City Arena')).toBeInTheDocument();
    expect(within(rock).getByText('2 tickets')).toBeInTheDocument();
    expect(within(rock).getByText('$99.00')).toBeInTheDocument();
    expect(within(rock).getByText(/Booked on .*13 Dec 2026/)).toBeInTheDocument();
    expect(within(rock).getByText('Confirmed')).toBeInTheDocument();
    expect(within(rock).getByText('Jan')).toBeInTheDocument();
    expect(within(rock).getByText('20')).toBeInTheDocument();
  });

  it('uses the singular for one ticket', async () => {
    bookingsAre(cancelled);
    await open();

    expect(within(await card('Tech Summit')).getByText('1 ticket')).toBeInTheDocument();
  });

  it('sends the signed-in user’s token', async () => {
    let header: string | null = null;
    server.use(
      http.get(ME, ({ request }) => {
        header = request.headers.get('authorization');
        return HttpResponse.json([upcoming]);
      }),
    );
    await open();
    await card('Rock Night');

    expect(header).toMatch(/^Bearer .+/);
  });

  it('invites the user to browse events when they have no bookings', async () => {
    bookingsAre();
    await open();

    expect(await screen.findByText('You have no bookings yet.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse events' })).toHaveAttribute('href', '/');
  });

  it('explains a failed load and lets the user try again', async () => {
    let calls = 0;
    server.use(
      http.get(ME, () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json({ error: 'Internal server error' }, { status: 500 })
          : HttpResponse.json([upcoming]);
      }),
    );
    const { user } = await open();

    expect(await screen.findByRole('alert')).toHaveTextContent('Internal server error');
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await card('Rock Night')).toBeInTheDocument();
  });
});

describe('MyBookingsPage: what can still be cancelled', () => {
  it('offers Cancel only on a confirmed booking the backend marks cancellable', async () => {
    bookingsAre(upcoming, cancelled, started);
    await open();

    expect(within(await card('Rock Night')).getByRole('button', { name: 'Cancel' })).toBeEnabled();
    expect(within(await card('Tech Summit')).queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
    expect(within(await card('Old Show')).queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
  });

  it('shows a cancelled booking as Cancelled, with when it was cancelled', async () => {
    bookingsAre(cancelled);
    await open();

    const tech = await card('Tech Summit');

    expect(within(tech).getByText('Cancelled')).toBeInTheDocument();
    expect(within(tech).getByText(/Cancelled on .*14 Dec 2026/)).toBeInTheDocument();
  });

  it('explains why a booking for a started event cannot be cancelled', async () => {
    bookingsAre(started);
    await open();

    expect(
      within(await card('Old Show')).getByText('This event has started, so the booking can no longer be cancelled.'),
    ).toBeInTheDocument();
  });
});

describe('MyBookingsPage: cancelling', () => {
  async function askToCancel() {
    bookingsAre(upcoming);
    const utils = await open();
    const rock = await card('Rock Night');
    await utils.user.click(within(rock).getByRole('button', { name: 'Cancel' }));
    const dialog = await screen.findByRole('dialog', { name: 'Cancel this booking?' });
    return { ...utils, dialog };
  }

  it('asks for confirmation first, naming the event and the tickets that go back on sale', async () => {
    const { dialog } = await askToCancel();

    expect(within(dialog).getByText(/Rock Night/)).toBeInTheDocument();
    expect(within(dialog).getByText(/2 tickets/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Yes, cancel booking' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Keep booking' })).toBeInTheDocument();
  });

  it('does nothing when the user keeps the booking, and returns focus to Cancel', async () => {
    const { user } = await askToCancel(); // no cancel handler: a request would fail the test

    await user.click(screen.getByRole('button', { name: 'Keep booking' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const cancel = within(screen.getByRole('article', { name: 'Rock Night' })).getByRole('button', { name: 'Cancel' });
    expect(cancel).toHaveFocus();
    expect(within(screen.getByRole('article', { name: 'Rock Night' })).getByText('Confirmed')).toBeInTheDocument();
  });

  it('closes on Escape without cancelling', async () => {
    const { user } = await askToCancel();

    await user.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('cancels the booking, updates the ticket in place and confirms', async () => {
    server.use(
      http.post(cancelUrl('booking-1'), () =>
        HttpResponse.json({
          ...upcoming,
          status: 'cancelled',
          cancelledAt: '2026-12-14T09:00:00.000Z',
          cancellable: false,
        }),
      ),
    );
    const { user, dialog } = await askToCancel();

    await user.click(within(dialog).getByRole('button', { name: 'Yes, cancel booking' }));

    expect(await screen.findByText('Booking for Rock Night cancelled.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const rock = screen.getByRole('article', { name: 'Rock Night' });
    expect(within(rock).getByText('Cancelled')).toBeInTheDocument();
    expect(within(rock).queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
  });

  it('disables the confirm button while the request is in flight', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    server.use(
      http.post(cancelUrl('booking-1'), async () => {
        await gate;
        return HttpResponse.json({ ...upcoming, status: 'cancelled', cancelledAt: '2026-12-14T09:00:00.000Z', cancellable: false });
      }),
    );
    const { user, dialog } = await askToCancel();

    await user.click(within(dialog).getByRole('button', { name: 'Yes, cancel booking' }));

    expect(await within(dialog).findByRole('button', { name: 'Cancelling…' })).toBeDisabled();
    release();
    await screen.findByText('Booking for Rock Night cancelled.');
  });

  it('shows the backend’s reason when cancelling is no longer possible, and refreshes the list', async () => {
    let listCalls = 0;
    server.use(
      http.get(ME, () => {
        listCalls += 1;
        return HttpResponse.json([listCalls === 1 ? upcoming : { ...upcoming, cancellable: false }]);
      }),
      http.post(cancelUrl('booking-1'), () =>
        HttpResponse.json(
          { error: 'This event has already started, so the booking can no longer be cancelled' },
          { status: 409 },
        ),
      ),
    );
    const utils = await open();
    await utils.user.click(within(await card('Rock Night')).getByRole('button', { name: 'Cancel' }));
    const dialog = await screen.findByRole('dialog');

    await utils.user.click(within(dialog).getByRole('button', { name: 'Yes, cancel booking' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('already started');
    await waitFor(() =>
      expect(within(screen.getByRole('article', { name: 'Rock Night' })).queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument(),
    );
  });
});
