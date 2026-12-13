import type { ReactNode } from 'react';

/**
 * Two-column frame for sign-in and register: a plain statement on the left, the ticket on the
 * right. On small screens the statement sits above the ticket.
 */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
      <div className="max-w-lg">
        <p className="font-display text-5xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl">
          Book your next night out.
        </p>
        <p className="mt-5 max-w-md text-lg text-ink-muted">
          Browse upcoming concerts, conferences, matches and plays, choose how many tickets you
          need, and keep every booking in one place.
        </p>
      </div>
      <div className="w-full max-w-md justify-self-center lg:justify-self-end">{children}</div>
    </div>
  );
}
