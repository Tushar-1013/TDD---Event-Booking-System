import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { admin, API_BASE, fakeJwt, jane, useMockServer } from './test/helpers';
import { renderApp } from './test/render';
import { loadSession } from './auth/session';

const server = useMockServer(
  http.get(`${API_BASE}/api/events`, () => HttpResponse.json([])),
  http.get(`${API_BASE}/api/bookings/me`, () => HttpResponse.json([])),
  http.get(`${API_BASE}/api/events/search`, () => HttpResponse.json([])),
);

const heading = (name: string | RegExp) => screen.findByRole('heading', { name });

describe('route protection', () => {
  it('sends a signed-out visitor from the home page to the sign-in page', async () => {
    renderApp('/');

    expect(await heading('Sign in')).toBeInTheDocument();
  });

  it('sends a signed-out visitor from My bookings to sign in, then back to My bookings after signing in', async () => {
    server.use(
      http.post(`${API_BASE}/api/auth/login`, () =>
        HttpResponse.json({ token: fakeJwt(jane), user: jane }),
      ),
    );
    const { user } = renderApp('/bookings');
    await heading('Sign in');

    await user.type(screen.getByLabelText('Email'), 'jane@example.com');
    await user.type(screen.getByLabelText('Password'), 'S3cret-pass');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await heading('My bookings')).toBeInTheDocument();
  });

  it('shows the events page to a signed-in user', async () => {
    renderApp('/', { signedInAs: jane });

    expect(await heading('Upcoming events')).toBeInTheDocument();
  });

  it('keeps signed-in users away from the sign-in and register pages', async () => {
    renderApp('/login', { signedInAs: jane });
    expect(await heading('Upcoming events')).toBeInTheDocument();
  });

  it('keeps signed-in users away from the register page', async () => {
    renderApp('/register', { signedInAs: jane });
    expect(await heading('Upcoming events')).toBeInTheDocument();
  });

  it('redirects a regular user away from the admin area', async () => {
    renderApp('/admin', { signedInAs: jane });

    expect(await heading('Upcoming events')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Manage events' })).not.toBeInTheDocument();
  });

  it('lets an admin into the admin area', async () => {
    renderApp('/admin', { signedInAs: admin });

    expect(await heading('Manage events')).toBeInTheDocument();
  });

  it('sends a signed-out visitor who opens the admin area to sign in', async () => {
    renderApp('/admin');

    expect(await heading('Sign in')).toBeInTheDocument();
  });

  it('shows a not-found page with a way home for unknown URLs', async () => {
    renderApp('/definitely/not/here', { signedInAs: jane });

    expect(await heading('Page not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /back to events/i })).toHaveAttribute('href', '/');
  });
});

describe('header navigation', () => {
  it('offers Sign in and Create account to a signed-out visitor, and no member links', async () => {
    renderApp('/login');
    await heading('Sign in');
    const nav = screen.getByRole('navigation');

    expect(nav).toHaveTextContent('Sign in');
    expect(screen.getAllByRole('link', { name: 'Create account' }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('link', { name: 'My bookings' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
  });

  it('shows a signed-in user their name, Events, My bookings and Sign out, but not Admin', async () => {
    renderApp('/', { signedInAs: jane });
    await heading('Upcoming events');

    expect(screen.getByText('Jane Doe')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Events' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: 'My bookings' })).toHaveAttribute('href', '/bookings');
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument();
  });

  it('shows an Admin link to admins only', async () => {
    renderApp('/', { signedInAs: admin });
    await heading('Upcoming events');

    expect(screen.getByRole('link', { name: 'Admin' })).toHaveAttribute('href', '/admin');
  });

  it('signs the user out, clears the stored session and returns to the sign-in page', async () => {
    const { user } = renderApp('/', { signedInAs: jane });
    await heading('Upcoming events');

    await user.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(await heading('Sign in')).toBeInTheDocument();
    expect(loadSession()).toBeNull();
  });

  it('has a brand link back to the home page', async () => {
    renderApp('/bookings', { signedInAs: jane });
    await heading('My bookings');

    expect(screen.getByRole('link', { name: 'Evently' })).toHaveAttribute('href', '/');
  });
});
