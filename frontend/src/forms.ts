import { ApiError } from './api/client';

export interface FormErrors {
  /** Messages keyed by field name, shown next to the matching input. */
  fields: Record<string, string>;
  /** A message that belongs to the whole form (wrong credentials, duplicate email, server down). */
  form: string | null;
}

export const NO_ERRORS: FormErrors = { fields: {}, form: null };

/**
 * Splits a failed request into per-field messages and a form-level message.
 * Field-level details (400) go next to their inputs; anything else is shown once for the form.
 */
export function toFormErrors(error: unknown): FormErrors {
  if (error instanceof ApiError) {
    if (error.details && Object.keys(error.details).length > 0) {
      return { fields: error.details, form: null };
    }
    return { fields: {}, form: error.message };
  }
  return { fields: {}, form: 'Something went wrong. Try again.' };
}

/** Returns `errors` without the message for one field (used when the user edits that field). */
export function withoutFieldError(errors: FormErrors, field: string): FormErrors {
  if (!(field in errors.fields)) return errors;
  const { [field]: _removed, ...rest } = errors.fields;
  return { ...errors, fields: rest };
}
