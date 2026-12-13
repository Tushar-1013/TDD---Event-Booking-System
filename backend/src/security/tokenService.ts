import jwt from 'jsonwebtoken';
import { UnauthorizedError } from '../errors';

export type UserRole = 'user' | 'admin';

/** The identity carried inside an access token. */
export interface TokenPayload {
  userId: string;
  role: UserRole;
}

/** Abstraction over token issuing/verification so middleware can be tested with a fake. */
export interface TokenService {
  sign(payload: TokenPayload): string;
  /** @throws UnauthorizedError when the token is invalid, tampered with or expired. */
  verify(token: string): TokenPayload;
}

const MIN_SECRET_LENGTH = 32;

/** HS256 JSON Web Token implementation of {@link TokenService}. */
export class JwtTokenService implements TokenService {
  constructor(
    private readonly secret: string,
    private readonly expiresInSeconds: number,
  ) {
    // Fail fast: a weak secret makes every token forgeable.
    if (secret.length < MIN_SECRET_LENGTH) {
      throw new Error(`JWT secret must be at least ${MIN_SECRET_LENGTH} characters long`);
    }
  }

  sign({ userId, role }: TokenPayload): string {
    return jwt.sign({ role }, this.secret, {
      subject: userId,
      algorithm: 'HS256',
      expiresIn: this.expiresInSeconds,
    });
  }

  verify(token: string): TokenPayload {
    try {
      // Pin the algorithm to block "alg: none" / algorithm-confusion attacks.
      const decoded = jwt.verify(token, this.secret, { algorithms: ['HS256'] });
      if (typeof decoded === 'string' || !decoded.sub || !isUserRole(decoded.role)) {
        throw new Error('Unexpected token payload');
      }
      return { userId: decoded.sub, role: decoded.role };
    } catch {
      throw new UnauthorizedError('Invalid or expired token');
    }
  }
}

function isUserRole(value: unknown): value is UserRole {
  return value === 'user' || value === 'admin';
}
