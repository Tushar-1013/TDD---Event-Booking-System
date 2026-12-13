import { ConflictError, ValidationError } from '../../src/errors';
import { seedAdmin } from '../../src/modules/users/seedAdmin';
import { FakePasswordHasher, InMemoryUserRepository } from '../helpers/fakes';

const input = { name: 'Site Admin', email: 'admin@example.com', password: 'Str0ng-admin-pass' };

function build() {
  const users = new InMemoryUserRepository();
  const hasher = new FakePasswordHasher();
  return { users, run: (data: unknown = input) => seedAdmin({ users, hasher }, data as typeof input) };
}

describe('seedAdmin', () => {
  it('creates an admin with a hashed password and a normalised email', async () => {
    const { users, run } = build();

    const result = await run({ ...input, email: '  Admin@Example.COM ' });

    expect(result).toEqual({ outcome: 'created' });
    expect(users.users).toHaveLength(1);
    expect(users.users[0]).toMatchObject({
      name: 'Site Admin',
      email: 'admin@example.com',
      role: 'admin',
      passwordHash: 'hashed:Str0ng-admin-pass',
    });
  });

  it('is idempotent: running again changes nothing, including the stored password', async () => {
    const { users, run } = build();
    await run();

    const result = await run({ ...input, password: 'A-different-password-1' });

    expect(result).toEqual({ outcome: 'already_exists' });
    expect(users.users).toHaveLength(1);
    expect(users.users[0].passwordHash).toBe('hashed:Str0ng-admin-pass');
  });

  it('refuses to silently promote an existing regular user (ConflictError)', async () => {
    const { users, run } = build();
    await users.create({ name: 'Jane', email: 'admin@example.com', passwordHash: 'x', role: 'user' });

    await expect(run()).rejects.toThrow(ConflictError);
    expect(users.users[0].role).toBe('user');
  });

  it.each([
    ['email', { email: 'not-an-email' }],
    ['password', { password: 'short' }],
    ['name', { name: ' ' }],
  ])('rejects an invalid %s and stores nothing', async (field, bad) => {
    const { users, run } = build();

    const attempt = run({ ...input, ...bad });

    await expect(attempt).rejects.toThrow(ValidationError);
    await expect(attempt).rejects.toMatchObject({ details: { [field]: expect.any(String) } });
    expect(users.users).toHaveLength(0);
  });
});
