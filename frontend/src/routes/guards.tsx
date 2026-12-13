import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

/** Router state carried to the sign-in page so the visitor can be sent back afterwards. */
interface FromState {
  from?: { pathname: string; search?: string };
}

/** Pages for signed-in users. Visitors are sent to sign in, remembering where they wanted to go. */
export function ProtectedRoute() {
  const { isAuthenticated } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

/** Pages for admins. The backend enforces this too; this only keeps the UI honest. */
export function AdminRoute() {
  const { isAuthenticated, isAdmin } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location }} />;
  if (!isAdmin) return <Navigate to="/" replace />;
  return <Outlet />;
}

/**
 * Sign-in and register pages. Signed-in users are sent on to the page they originally wanted
 * (or home); this is also what completes a sign-in, since it reacts to the auth state change.
 */
export function GuestRoute() {
  const { isAuthenticated } = useAuth();
  const location = useLocation();

  if (isAuthenticated) {
    const from = (location.state as FromState | null)?.from;
    return <Navigate to={from ? `${from.pathname}${from.search ?? ''}` : '/'} replace />;
  }
  return <Outlet />;
}
