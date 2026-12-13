import { RequestHandler } from 'express';
import { UnauthorizedError } from '../errors';
import { TokenPayload, TokenService } from '../security/tokenService';

declare global {
  namespace Express {
    interface Request {
      /** The authenticated caller; set by `authenticate`. */
      user?: TokenPayload;
    }
  }
}

/** Matches "Bearer <token>"; the scheme is case-insensitive per RFC 7235. */
const BEARER_PATTERN = /^Bearer\s+(\S+)$/i;

/**
 * Requires a valid `Authorization: Bearer <jwt>` header and exposes the caller as `req.user`.
 * Throws UnauthorizedError (401) otherwise; Express 5 routes the throw to the error handler.
 */
export function authenticate(tokens: TokenService): RequestHandler {
  return (req, _res, next) => {
    const match = BEARER_PATTERN.exec(req.headers.authorization ?? '');
    if (!match) {
      throw new UnauthorizedError('Authentication required');
    }
    req.user = tokens.verify(match[1]);
    next();
  };
}
