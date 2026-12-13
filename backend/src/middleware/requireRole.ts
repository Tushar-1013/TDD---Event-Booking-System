import { RequestHandler } from 'express';
import { ForbiddenError, UnauthorizedError } from '../errors';
import { UserRole } from '../security/tokenService';

/**
 * Restricts a route to callers with the given role. Use it AFTER `authenticate`.
 * If no identity is present (mis-wired route) it fails closed with 401 rather than allowing access.
 */
export function requireRole(role: UserRole): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }
    if (req.user.role !== role) {
      throw new ForbiddenError();
    }
    next();
  };
}
