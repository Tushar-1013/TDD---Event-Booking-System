import type { ReactNode } from 'react';

interface TicketProps {
  /** The top part of the ticket: a title and a line of context. */
  stub: ReactNode;
  className?: string;
  /** Tighter padding for cards in a grid. */
  compact?: boolean;
  children: ReactNode;
}

/** A ticket-shaped panel: a stub, a perforated tear line with notches, then the body. */
export function Ticket({ stub, className = '', compact = false, children }: TicketProps) {
  const stubPadding = compact ? 'px-5 pb-4 pt-5' : 'px-6 pb-5 pt-6 sm:px-8';
  const bodyPadding = compact ? 'px-5 pb-5 pt-4' : 'px-6 pb-7 pt-6 sm:px-8';
  return (
    <div className={`ticket ${className}`}>
      <div className={stubPadding}>{stub}</div>
      <div className="ticket-perforation" aria-hidden="true" />
      <div className={bodyPadding}>{children}</div>
    </div>
  );
}
