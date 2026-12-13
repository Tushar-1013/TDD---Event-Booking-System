import { ReactNode, useId, useRef, useState } from 'react';
import { ApiError } from '../api/client';
import { Button } from './Button';
import { FormAlert } from './FormAlert';
import { Modal } from './Modal';
import { Ticket } from './Ticket';

interface ConfirmDialogProps {
  title: string;
  /** Explains exactly what will happen. */
  children: ReactNode;
  confirmLabel: string;
  /** Shown on the confirm button while `onConfirm` is running. */
  pendingLabel: string;
  dismissLabel: string;
  /** Resolve to finish (the parent then closes the dialog); throw to show the error here. */
  onConfirm: () => Promise<void>;
  onClose: () => void;
}

/**
 * Asks the user to confirm a destructive action. Focus starts on the safe choice (dismiss),
 * so pressing Enter or Space straight away never destroys anything.
 */
export function ConfirmDialog({
  title,
  children,
  confirmLabel,
  pendingLabel,
  dismissLabel,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const titleId = useId();
  const dismissRef = useRef<HTMLButtonElement>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setSubmitting(true);
    setError(null);
    try {
      await onConfirm();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : 'Something went wrong. Try again.');
      setSubmitting(false);
    }
  }

  return (
    <Modal titleId={titleId} onClose={onClose} initialFocus={dismissRef}>
      <Ticket
        stub={
          <h2 id={titleId} className="font-display text-2xl font-extrabold tracking-tight">
            {title}
          </h2>
        }
      >
        <div className="space-y-4">
          <FormAlert message={error} />
          <p className="text-ink-muted">{children}</p>
          <div className="flex gap-2">
            <Button variant="danger" disabled={submitting} onClick={confirm} className="flex-1">
              {submitting ? pendingLabel : confirmLabel}
            </Button>
            <Button ref={dismissRef} variant="ghost" onClick={onClose}>
              {dismissLabel}
            </Button>
          </div>
        </div>
      </Ticket>
    </Modal>
  );
}
