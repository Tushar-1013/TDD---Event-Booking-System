import { PasswordHasher } from '../../src/security/passwordHasher';
import { TokenPayload, TokenService } from '../../src/security/tokenService';
import { AuthService } from '../../src/modules/auth/authService';
import { AppServices } from '../../src/compositionRoot';
import { NewUser, User, UserRepository } from '../../src/modules/users/userRepository';

/** In-memory UserRepository: lets service tests run without a database. */
export class InMemoryUserRepository implements UserRepository {
  readonly users: User[] = [];
  private nextId = 1;

  async findByEmail(email: string): Promise<User | null> {
    return this.users.find((u) => u.email.toLowerCase() === email.toLowerCase()) ?? null;
  }

  async create(newUser: NewUser): Promise<User> {
    const user: User = { id: `user-${this.nextId++}`, createdAt: new Date(), ...newUser };
    this.users.push(user);
    return user;
  }
}

/** Predictable, non-cryptographic hasher for unit tests. */
export class FakePasswordHasher implements PasswordHasher {
  async hash(plainText: string): Promise<string> {
    return `hashed:${plainText}`;
  }
  async compare(plainText: string, hash: string): Promise<boolean> {
    return hash === `hashed:${plainText}`;
  }
}

/** Token service whose tokens are readable strings: `token:<userId>:<role>`. */
export class FakeTokenService implements TokenService {
  sign({ userId, role }: TokenPayload): string {
    return `token:${userId}:${role}`;
  }
  verify(token: string): TokenPayload {
    const [, userId, role] = token.split(':');
    return { userId, role: role as TokenPayload['role'] };
  }
}

/** Fully in-memory services for HTTP tests that must not touch a database. */
export function buildFakeServices(overrides: Partial<AppServices> = {}): AppServices {
  const tokenService = new FakeTokenService();
  return {
    tokenService,
    authService: new AuthService({
      users: new InMemoryUserRepository(),
      hasher: new FakePasswordHasher(),
      tokens: tokenService,
    }),
    ...overrides,
  };
}
