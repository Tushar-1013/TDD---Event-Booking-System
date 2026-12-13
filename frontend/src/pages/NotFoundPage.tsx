import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <div className="max-w-lg">
      <h1 className="font-display text-4xl font-extrabold tracking-tight">Page not found</h1>
      <p className="mt-3 text-lg text-ink-muted">
        The page you opened doesn’t exist, or it has moved.
      </p>
      <Link
        to="/"
        className="mt-6 inline-flex rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-dark"
      >
        Back to events
      </Link>
    </div>
  );
}
