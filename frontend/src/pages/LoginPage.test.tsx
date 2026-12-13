import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { API_BASE, fakeJwt, jane, useMockServer } from '../test/helpers';
import { renderApp } from '../test/render';

const server = useMockServer(http.get(`${API_BASE}/api/events`, () => HttpResponse.json([])));

async function fillAndSubmit(user: ReturnType<typeof renderApp>['user'], email: string, password: string) {
  await user.type(screen.getByLabelText('Email'), email);
  await user.type(screen.getByLabelText('Password'), password);
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
}

describe('LoginPage', () => {
  it('shows labelled email and password fields, a submit button and a link to register', async () => {
    renderApp('/login');

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('type', 'email');
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password');
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
    // Scoped to <main>: the header has its own "Create account" link.
    expect(within(screen.getByRole('main')).getByRole('link', { name: /create an account|create one|register/i })).toHaveAttribute('href', '/register');
  });

  it('sends the credentials, then lands on the events page signed in', async () => {
    let sent: unknown;
    server.use(
      http.post(`${API_BASE}/api/auth/login`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ token: fakeJwt(jane), user: jane });
      }),
    );
    const { user } = renderApp('/login');
    await screen.findByRole('heading', { name: 'Sign in' });

    await fillAndSubmit(user, 'jane@example.com', 'S3cret-pass');

    expect(await screen.findByRole('heading', { name: 'Upcoming events' })).toBeInTheDocument();
    expect(sent).toEqual({ email: 'jane@example.com', password: 'S3cret-pass' });
    expect(screen.getByText('Jane Doe')).toBeInTheDocument();
  });

  it('shows the backend message for wrong credentials and lets the user try again', async () => {
    server.use(
      http.post(`${API_BASE}/api/auth/login`, () =>
        HttpResponse.json({ error: 'Invalid email or password' }, { status: 401 }),
      ),
    );
    const { user } = renderApp('/login');
    await screen.findByRole('heading', { name: 'Sign in' });

    await fillAndSubmit(user, 'jane@example.com', 'wrong-pass');

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  });

  it('disables the button and says so while the request is in flight', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    server.use(
      http.post(`${API_BASE}/api/auth/login`, async () => {
        await gate;
        return HttpResponse.json({ token: fakeJwt(jane), user: jane });
      }),
    );
    const { user } = renderApp('/login');
    await screen.findByRole('heading', { name: 'Sign in' });

    await fillAndSubmit(user, 'jane@example.com', 'S3cret-pass');

    const busy = await screen.findByRole('button', { name: /signing in/i });
    expect(busy).toBeDisabled();
    release();
    await screen.findByRole('heading', { name: 'Upcoming events' });
  });

  it('marks the offending fields and shows their messages when the backend rejects the input', async () => {
    server.use(
      http.post(`${API_BASE}/api/auth/login`, () =>
        HttpResponse.json(
          { error: 'Invalid input', details: { email: 'Email is required', password: 'Password is required' } },
          { status: 400 },
        ),
      ),
    );
    const { user } = renderApp('/login');
    await screen.findByRole('heading', { name: 'Sign in' });

    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true'));
    expect(screen.getByLabelText('Password')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
  });

  it('shows a friendly message when the server cannot be reached', async () => {
    server.use(http.post(`${API_BASE}/api/auth/login`, () => HttpResponse.error()));
    const { user } = renderApp('/login');
    await screen.findByRole('heading', { name: 'Sign in' });

    await fillAndSubmit(user, 'jane@example.com', 'S3cret-pass');

    expect(await screen.findByRole('alert')).toHaveTextContent(/cannot reach the server/i);
  });
});
