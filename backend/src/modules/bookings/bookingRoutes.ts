import { Request, Router } from 'express';
import { UnauthorizedError } from '../../errors';
import { authenticate } from '../../middleware/authenticate';
import { TokenService } from '../../security/tokenService';
import { BookingService } from './bookingService';

/** The caller's id comes from the verified token, never from the request body. */
function callerId(req: Request): string {
  if (!req.user) throw new UnauthorizedError('Authentication required'); // unreachable behind authenticate
  return req.user.userId;
}

/**
 * Mounted at /api. It spans two URL prefixes (/events/:id/book and /bookings/...), so
 * authentication is applied per route: a router-wide `use` here would also guard /api/auth.
 */
export function createBookingRouter(bookingService: BookingService, tokens: TokenService): Router {
  const router = Router();
  const requireLogin = authenticate(tokens);

  router.post('/events/:id/book', requireLogin, async (req, res) => {
    res.status(201).json(await bookingService.book(callerId(req), req.params.id, req.body));
  });

  router.get('/bookings/me', requireLogin, async (req, res) => {
    res.json(await bookingService.listForUser(callerId(req)));
  });

  router.post('/bookings/:id/cancel', requireLogin, async (req, res) => {
    res.json(await bookingService.cancel(callerId(req), req.params.id));
  });

  return router;
}
