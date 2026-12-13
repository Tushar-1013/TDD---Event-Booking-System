import { Pool } from 'pg';
import { AuthService } from './modules/auth/authService';
import { PgUserRepository } from './modules/users/pgUserRepository';
import { BcryptPasswordHasher } from './security/passwordHasher';
import { JwtTokenService, TokenService } from './security/tokenService';

export interface ServiceOptions {
  jwtSecret: string;
  jwtExpiresInSeconds: number;
  bcryptCost: number;
}

/** Everything the HTTP layer needs. Each feature module adds its service here. */
export interface AppServices {
  authService: AuthService;
  tokenService: TokenService;
}

/**
 * Composition root: the one place where concrete implementations are chosen and wired together.
 * Keeping it here lets every other class depend only on interfaces.
 */
export function createServices(pool: Pool, options: ServiceOptions): AppServices {
  const tokenService = new JwtTokenService(options.jwtSecret, options.jwtExpiresInSeconds);
  const authService = new AuthService({
    users: new PgUserRepository(pool),
    hasher: new BcryptPasswordHasher(options.bcryptCost),
    tokens: tokenService,
  });
  return { authService, tokenService };
}
