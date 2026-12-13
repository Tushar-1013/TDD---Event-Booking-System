import { ComponentProps, useId } from 'react';

// ComponentProps (not InputHTMLAttributes) so `ref` is accepted: in React 19 it is an ordinary prop.
interface TextFieldProps extends ComponentProps<'input'> {
  label: string;
  /** Validation message for this field; also marks the input invalid for assistive technology. */
  error?: string;
  /** Always-visible guidance, e.g. password rules. */
  hint?: string;
}

/** A labelled input whose error and hint are announced together with the field. */
export function TextField({ label, error, hint, className = '', ...inputProps }: TextFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ');

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={`block w-full rounded-lg border bg-white px-3 py-2.5 text-base transition-colors placeholder:text-ink-muted/70 ${
          error ? 'border-danger' : 'border-line hover:border-ink-muted'
        } ${className}`}
        {...inputProps}
      />
      {hint && (
        <p id={hintId} className="mt-1.5 text-sm text-ink-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="mt-1.5 text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
