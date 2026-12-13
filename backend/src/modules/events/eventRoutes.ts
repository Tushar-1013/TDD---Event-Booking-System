import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { requireRole } from '../../middleware/requireRole';
import { TokenService } from '../../security/tokenService';
import { EventService } from './eventService';

/**
 * Mounted at /api/events. Every route needs a valid token; the write routes are admin only.
 * Handlers stay thin: Express 5 forwards rejected promises to the central error handler.
 */
export function createEventRouter(eventService: EventService, tokens: TokenService): Router {
  const router = Router();
  const adminOnly = requireRole('admin');

  router.use(authenticate(tokens));

  router.get('/', async (_req, res) => {
    res.json(await eventService.listUpcoming());
  });

  // Registered before any "/:id" route so "search" is never read as an event id.
  router.get('/search', async (req, res) => {
    res.json(await eventService.search(req.query));
  });

  router.post('/', adminOnly, async (req, res) => {
    res.status(201).json(await eventService.create(req.body));
  });

  router.put('/:id', adminOnly, async (req, res) => {
    res.json(await eventService.update(req.params.id, req.body));
  });

  router.delete('/:id', adminOnly, async (req, res) => {
    await eventService.delete(req.params.id);
    res.status(204).end();
  });

  router.post('/:id/add-seats', adminOnly, async (req, res) => {
    res.json(await eventService.addSeats(req.params.id, req.body));
  });

  return router;
}
