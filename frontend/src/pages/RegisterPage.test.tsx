import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { API_BASE, fakeJwt, jane, useMockServer } from '../test/helpers';
import { renderApp } from '../test/render';

const server = useMockServer(http.get(`${API_BASE}/api/events`, () => HttpResponse.json([])));

async function fillAndSubmit(
  user: ReturnType<typeof renderApp>['user'],
  { name, email, password }: { name: string; email: string; password: string },
) {
  await user.type(screen.getByLabelText('Name'), name);
  await user.type(screen.getByLabelText('Email'), email);
  await user.type(screen.getByLabelText('Password'), password);
  await user.click(screen.getByRole('button', { name: 'Create account' }));
}

const valid = { name: 'Jane Doe', email: 'jane@example.com', password: 'S3cret-pass' };

describe('RegisterPage', () => {
  it('shows labelled name, email and password fields with a password hint and a link to sign in', async () => {
    renderApp('/register');

    expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('type', 'email');
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password');
    expect(screen.getByText(/at least 8 characters/i)).toBeInTheDocument();
    // Scoped to <main>: the header has its own "Sign in" link.
    expect(within(screen.getByRole('main')).getByRole('link', { name: /sign in/i })).toHaveAttribute('href', '/login');
  });

  it('creates the account and lands on the events page signed in', async () => {
    let sent: unknown;
    server.use(
      http.post(`${API_BASE}/api/auth/register`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ token: fakeJwt(jane), user: jane }, { status: 201 });
      }),
    );
    const { user } = renderApp('/register');
    await screen.findByRole('heading', { name: 'Create your account' });

    await fillAndSubmit(user, valid);

    expect(await screen.findByRole('heading', { name: 'Upcoming events' })).toBeInTheDocument();
    expect(sent).toEqual(valid);
    expect(screen.getByText('Jane Doe')).toBeInTheDocument();
  });

  it('shows each backend validation message next to its own field', async () => {
    server.use(
      http.post(`${API_BASE}/api/auth/register`, () =>
        HttpResponse.json(
          {
            error: 'Invalid input',
            details: {
              name: 'Name is required',
              email: 'Must be a valid email address',
              password: 'Password must be at least 8 characters',
            },
          },
          { status: 400 },
        ),
      ),
    );
    const { user } = renderApp('/register');
    await screen.findByRole('heading', { name: 'Create your account' });

    await fillAndSubmit(user, { name: 'x', email: 'nope', password: 'short' });

    await waitFor(() => expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true'));
    expect(screen.getByLabelText('Name')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Password')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Name is required')).toBeInTheDocument();
    expect(screen.getByText('Must be a valid email address')).toBeInTheDocument();
    expect(screen.getByText('Password must be at least 8 characters')).toBeInTheDocument();
  });

  it('tells the user when the email is already registered', async () => {
    server.use(
      http.post(`${API_BASE}/api/auth/register`, () =>
        HttpResponse.json({ error: 'An account with this email already exists' }, { status: 409 }),
      ),
    );
    const { user } = renderApp('/register');
    await screen.findByRole('heading', { name: 'Create your account' });

    await fillAndSubmit(user, valid);

    expect(await screen.findByRole('alert')).toHaveTextContent('An account with this email already exists');
    expect(screen.getByRole('button', { name: 'Create account' })).toBeEnabled();
  });

  it('disables the button while the account is being created', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    server.use(
      http.post(`${API_BASE}/api/auth/register`, async () => {
        await gate;
        return HttpResponse.json({ token: fakeJwt(jane), user: jane }, { status: 201 });
      }),
    );
    const { user } = renderApp('/register');
    await screen.findByRole('heading', { name: 'Create your account' });

    await fillAndSubmit(user, valid);

    expect(await screen.findByRole('button', { name: /creating account/i })).toBeDisabled();
    release();
    await screen.findByRole('heading', { name: 'Upcoming events' });
  });

  it('clears an old field error as soon as the user edits that field', async () => {
    server.use(
      http.post(`${API_BASE}/api/auth/register`, () =>
        HttpResponse.json(
          { error: 'Invalid input', details: { email: 'Must be a valid email address' } },
          { status: 400 },
        ),
      ),
    );
    const { user } = renderApp('/register');
    await screen.findByRole('heading', { name: 'Create your account' });
    await fillAndSubmit(user, { ...valid, email: 'nope' });
    await screen.findByText('Must be a valid email address');

    await user.type(screen.getByLabelText('Email'), 'x');

    expect(screen.queryByText('Must be a valid email address')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Email')).not.toHaveAttribute('aria-invalid', 'true');
  });
});
