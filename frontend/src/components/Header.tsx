import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { Button } from './Button';

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors ${
    isActive ? 'bg-brand-soft text-brand-dark' : 'text-ink-muted hover:text-ink'
  }`;

/** Site header: brand on the left, navigation that depends on who is signed in on the right. */
export function Header() {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();

  return (
    <header className="border-b border-line bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
        <Link to="/" className="font-display text-2xl font-extrabold tracking-tight text-ink">
          Evently
        </Link>

        <nav aria-label="Main" className="flex flex-wrap items-center gap-1">
          {isAuthenticated ? (
            <>
              <NavLink to="/" end className={navLinkClass}>
                Events
              </NavLink>
              <NavLink to="/bookings" className={navLinkClass}>
                My bookings
              </NavLink>
              {isAdmin && (
                <NavLink to="/admin" className={navLinkClass}>
                  Admin
                </NavLink>
              )}
              <span className="ml-3 hidden text-sm font-medium sm:inline">{user?.name}</span>
              <Button variant="ghost" onClick={logout} className="ml-1">
                Sign out
              </Button>
            </>
          ) : (
            <>
              <NavLink to="/login" className={navLinkClass}>
                Sign in
              </NavLink>
              <Link
                to="/register"
                className="ml-1 rounded-lg bg-brand px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-dark"
              >
                Create account
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
