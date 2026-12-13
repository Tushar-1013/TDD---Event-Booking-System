import express, { Application, Request, Response } from 'express';
import { AppServices } from './compositionRoot';
import { errorHandler } from './middleware/errorHandler';
import { createAuthRouter } from './modules/auth/authRoutes';
import { createBookingRouter } from './modules/bookings/bookingRoutes';
import { createEventRouter } from './modules/events/eventRoutes';
import cors from 'cors';

/**
 * Builds the Express application without starting a listener, so tests can
 * drive it through supertest. Feature routers are mounted here as they are built.
 */
export function createApp(services: AppServices): Application {
  const app = express();
  app.use(cors())
  app.use(express.json());

  app.use('/api/auth', createAuthRouter(services.authService));
  app.use('/api/events', createEventRouter(services.eventService, services.tokenService));
  app.use('/api', createBookingRouter(services.bookingService, services.tokenService));

  // Unknown routes -> JSON 404 (keeps every response machine-readable).
  app.use((_req: Request, res: Response) => {
    res.status(404).json({ error: 'Route not found' });
  });

  app.use(errorHandler);

  return app;
}
