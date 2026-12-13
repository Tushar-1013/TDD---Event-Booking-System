import type { ReactNode } from 'react';

interface TicketProps {
  /** The top part of the ticket: a title and a line of context. */
  stub: ReactNode;
  className?: string;
  children: ReactNode;
}

/** A ticket-shaped panel: a stub, a perforated tear line with notches, then the body. */
export function Ticket({ stub, className = '', children }: TicketProps) {
  return (
    <div className={`ticket ${className}`}>
      <div className="px-6 pb-5 pt-6 sm:px-8">{stub}</div>
      <div className="ticket-perforation" aria-hidden="true" />
      <div className="px-6 pb-7 pt-6 sm:px-8">{children}</div>
    </div>
  );
}
