import { KeyboardEvent, ReactNode, RefObject, useEffect, useRef } from 'react';

interface ModalProps {
  /** Id of the element that names the dialog (its visible title). */
  titleId: string;
  onClose: () => void;
  /** The element that receives focus when the dialog opens. Pick the safest control. */
  initialFocus: RefObject<HTMLElement | null>;
  /** A wider frame for dialogs that hold a longer form. */
  wide?: boolean;
  children: ReactNode;
}

const FOCUSABLE = 'button:not(:disabled), input:not(:disabled), a[href], select:not(:disabled)';

/**
 * Accessible modal frame: dark backdrop (click to close), Escape to close, focus moved in on
 * open, and Tab / Shift+Tab kept inside. Content is supplied by the caller.
 */
export function Modal({ titleId, onClose, initialFocus, wide = false, children }: ModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    initialFocus.current?.focus();
    function closeOnEscape(keyEvent: globalThis.KeyboardEvent) {
      if (keyEvent.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [initialFocus, onClose]);

  function trapFocus(keyEvent: KeyboardEvent) {
    if (keyEvent.key !== 'Tab' || !dialogRef.current) return;
    const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (keyEvent.shiftKey && document.activeElement === first) {
      keyEvent.preventDefault();
      last.focus();
    } else if (!keyEvent.shiftKey && document.activeElement === last) {
      keyEvent.preventDefault();
      first.focus();
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-ink/60 p-4"
      onMouseDown={(mouseEvent) => {
        if (mouseEvent.target === mouseEvent.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={trapFocus}
        className={`w-full ${wide ? 'max-w-lg' : 'max-w-md'}`}
      >
        {children}
      </div>
    </div>
  );
}
