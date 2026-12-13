import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import type { User } from '../api/types';
import { AppRoutes } from '../AppRoutes';
import { AuthProvider } from '../auth/AuthContext';
import { saveSession } from '../auth/session';
import { API_BASE, fakeJwt } from './helpers';

interface RenderAppOptions {
  /** Pretend this user is already signed in (a valid session is placed in localStorage). */
  signedInAs?: User;
}

/** Renders the real app (providers + routes) at `route` inside an in-memory router. */
export function renderApp(route = '/', { signedInAs }: RenderAppOptions = {}) {
  localStorage.clear();
  if (signedInAs) saveSession({ token: fakeJwt(signedInAs), user: signedInAs });

  return {
    user: userEvent.setup(),
    ...render(
      <AuthProvider baseUrl={API_BASE}>
        <MemoryRouter initialEntries={[route]}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    ),
  };
}
