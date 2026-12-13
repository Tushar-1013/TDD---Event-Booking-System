import { ConflictError } from '../../errors';
import { PasswordHasher } from '../../security/passwordHasher';
import { parseInput } from '../validation';
import { RegisterInput, registerSchema } from '../auth/authSchemas';
import { UserRepository } from './userRepository';

export type SeedAdminResult = { outcome: 'created' } | { outcome: 'already_exists' };

interface SeedAdminDependencies {
  users: UserRepository;
  hasher: PasswordHasher;
}

/**
 * Creates the first admin account. Registration can never produce an admin (see AuthService),
 * so this is the one sanctioned way in.
 *
 * - Idempotent: if the admin already exists nothing changes, in particular the password,
 *   so re-running the script cannot be used to reset it.
 * - Never promotes an existing regular user: that would silently escalate privileges.
 * - Applies the same validation as registration, so an admin cannot have a weaker password.
 */
export async function seedAdmin(
  { users, hasher }: SeedAdminDependencies,
  input: RegisterInput,
): Promise<SeedAdminResult> {
  const { name, email, password } = parseInput(registerSchema, input);

  const existing = await users.findByEmail(email);
  if (existing) {
    if (existing.role === 'admin') return { outcome: 'already_exists' };
    throw new ConflictError('An account with this email already exists and is not an admin');
  }

  await users.create({ name, email, passwordHash: await hasher.hash(password), role: 'admin' });
  return { outcome: 'created' };
}
