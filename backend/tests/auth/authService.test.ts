import { ConflictError, UnauthorizedError, ValidationError } from '../../src/errors';
import { AuthService } from '../../src/modules/auth/authService';
import { FakePasswordHasher, FakeTokenService, InMemoryUserRepository } from '../helpers/fakes';

const validInput = { name: 'Jane Doe', email: 'jane@example.com', password: 'S3cret-pass' };

function buildService() {
  const users = new InMemoryUserRepository();
  const service = new AuthService({
    users,
    hasher: new FakePasswordHasher(),
    tokens: new FakeTokenService(),
  });
  return { users, service };
}

describe('AuthService.register', () => {
  it('creates the user and returns a token with the public user (no password hash)', async () => {
    const { service } = buildService();

    const result = await service.register(validInput);

    expect(result.token).toBe('token:user-1:user');
    expect(result.user).toEqual({
      id: 'user-1',
      name: 'Jane Doe',
      email: 'jane@example.com',
      role: 'user',
    });
    expect(JSON.stringify(result)).not.toContain('hash');
  });

  it('stores a hashed password, never the plain text', async () => {
    const { service, users } = buildService();

    await service.register(validInput);

    expect(users.users[0].passwordHash).toBe('hashed:S3cret-pass');
  });

  it('normalises the email (trimmed, lower-cased)', async () => {
    const { service, users } = buildService();

    await service.register({ ...validInput, email: '  Jane@Example.COM ' });

    expect(users.users[0].email).toBe('jane@example.com');
  });

  it('always creates a regular user, ignoring any role in the input (no self-promotion)', async () => {
    const { service } = buildService();

    const result = await service.register({ ...validInput, role: 'admin' } as never);

    expect(result.user.role).toBe('user');
  });

  it('rejects an email that is already registered, ignoring case', async () => {
    const { service } = buildService();
    await service.register(validInput);

    await expect(service.register({ ...validInput, email: 'JANE@example.com' })).rejects.toThrow(
      ConflictError,
    );
  });

  it.each([
    ['name', { name: '   ' }],
    ['email', { email: 'not-an-email' }],
    ['password', { password: 'short' }],
  ])('rejects an invalid %s with a field-level message and stores nothing', async (field, bad) => {
    const { service, users } = buildService();

    const attempt = service.register({ ...validInput, ...bad });

    await expect(attempt).rejects.toThrow(ValidationError);
    await expect(attempt).rejects.toMatchObject({ details: { [field]: expect.any(String) } });
    expect(users.users).toHaveLength(0);
  });

  it('rejects a missing body', async () => {
    const { service } = buildService();

    await expect(service.register(undefined as never)).rejects.toThrow(ValidationError);
  });
});

describe('AuthService.login', () => {
  it('returns a token and the public user for valid credentials', async () => {
    const { service } = buildService();
    await service.register(validInput);

    const result = await service.login({ email: validInput.email, password: validInput.password });

    expect(result.token).toBe('token:user-1:user');
    expect(result.user.email).toBe('jane@example.com');
  });

  it('matches the email ignoring case and surrounding whitespace', async () => {
    const { service } = buildService();
    await service.register(validInput);

    await expect(
      service.login({ email: ' JANE@example.com ', password: validInput.password }),
    ).resolves.toBeDefined();
  });

  it('rejects a wrong password with a generic message', async () => {
    const { service } = buildService();
    await service.register(validInput);

    await expect(
      service.login({ email: validInput.email, password: 'wrong-password' }),
    ).rejects.toThrow(new UnauthorizedError('Invalid email or password'));
  });

  it('gives the same generic error for an unknown email (no user enumeration)', async () => {
    const { service } = buildService();

    await expect(
      service.login({ email: 'ghost@example.com', password: 'whatever-pass' }),
    ).rejects.toThrow(new UnauthorizedError('Invalid email or password'));
  });

  it('rejects a missing email or password as a validation error', async () => {
    const { service } = buildService();

    await expect(service.login({ email: '', password: '' })).rejects.toThrow(ValidationError);
    await expect(service.login(undefined as never)).rejects.toThrow(ValidationError);
  });
});
