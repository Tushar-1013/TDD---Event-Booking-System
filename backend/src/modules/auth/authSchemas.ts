import { z } from 'zod';
import { ValidationError } from '../../errors';

/** bcrypt only uses the first 72 bytes of a password, so longer input adds no security. */
const MAX_PASSWORD_LENGTH = 72;

const email = z
  .string({ error: 'Email is required' })
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: 'Must be a valid email address' }).max(255));

export const registerSchema = z.object({
  name: z.string({ error: 'Name is required' }).trim().min(1, 'Name is required').max(100),
  email,
  password: z
    .string({ error: 'Password is required' })
    .min(8, 'Password must be at least 8 characters')
    .max(MAX_PASSWORD_LENGTH, `Password must be at most ${MAX_PASSWORD_LENGTH} characters`),
});

/** Login is deliberately lenient about format: bad credentials are reported as 401, not 400. */
export const loginSchema = z.object({
  email: z.string({ error: 'Email is required' }).trim().toLowerCase().min(1, 'Email is required'),
  password: z.string({ error: 'Password is required' }).min(1, 'Password is required'),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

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
