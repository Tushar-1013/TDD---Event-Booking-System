import express, { Application, Request, Response } from 'express';
import { AppServices } from './compositionRoot';
import { errorHandler } from './middleware/errorHandler';
import { createAuthRouter } from './modules/auth/authRoutes';

/**
 * Builds the Express application without starting a listener, so tests can
 * drive it through supertest. Feature routers are mounted here as they are built.
 */
export function createApp(services: AppServices): Application {
  const app = express();
  app.use(express.json());

  app.use('/api/auth', createAuthRouter(services.authService));

  // Unknown routes -> JSON 404 (keeps every response machine-readable).
  app.use((_req: Request, res: Response) => {
    res.status(404).json({ error: 'Route not found' });
  });

  app.use(errorHandler);

  return app;
}
