import { z } from 'zod';
import { ValidationError } from '../errors';

/**
 * Validates untrusted input against a schema, returning the parsed (trimmed, normalised) value.
 * Unknown keys such as `role` are stripped. Throws ValidationError with one message per field.
 */
export function parseInput<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (result.success) return result.data;

  const details: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const field = String(issue.path[0] ?? 'body');
    details[field] ??= issue.message; // keep the first problem per field
  }
  throw new ValidationError('Invalid input', details);
}
