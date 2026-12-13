import { ConflictError, UnauthorizedError } from '../../errors';
import { PasswordHasher } from '../../security/passwordHasher';
import { TokenService, UserRole } from '../../security/tokenService';
import { User, UserRepository } from '../users/userRepository';
import { parseInput } from '../validation';
import { LoginInput, loginSchema, RegisterInput, registerSchema } from './authSchemas';

/** The user fields that are safe to send to clients. */
export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface AuthResult {
  token: string;
  user: PublicUser;
}

interface AuthServiceDependencies {
  users: UserRepository;
  hasher: PasswordHasher;
  tokens: TokenService;
}

/** Registration and login. Knows nothing about HTTP or SQL (see its injected dependencies). */
export class AuthService {
  constructor(private readonly deps: AuthServiceDependencies) {}

  /** Creates a regular user. Any `role` supplied by the caller is ignored. */
  async register(input: RegisterInput): Promise<AuthResult> {
    const { name, email, password } = parseInput(registerSchema, input);

    if (await this.deps.users.findByEmail(email)) {
      throw new ConflictError('An account with this email already exists');
    }

    const user = await this.deps.users.create({
      name,
      email,
      passwordHash: await this.deps.hasher.hash(password),
      role: 'user',
    });
    return this.toAuthResult(user);
  }

  /** Reports wrong password and unknown email identically to avoid leaking which emails exist. */
  async login(input: LoginInput): Promise<AuthResult> {
    const { email, password } = parseInput(loginSchema, input);

    const user = await this.deps.users.findByEmail(email);
    const passwordMatches = user && (await this.deps.hasher.compare(password, user.passwordHash));
    if (!user || !passwordMatches) {
      throw new UnauthorizedError('Invalid email or password');
    }
    return this.toAuthResult(user);
  }

  private toAuthResult(user: User): AuthResult {
    return {
      token: this.deps.tokens.sign({ userId: user.id, role: user.role }),
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    };
  }
}
