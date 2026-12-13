import express, { Application, NextFunction, Request, Response } from 'express';
import { AppServices } from './compositionRoot';
import { AppError, ValidationError } from './errors';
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

  // Central error handler. Must keep the 4-argument signature for Express.
  app.use((err: Error & { type?: string }, _req: Request, res: Response, _next: NextFunction) => {
    if (err.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Malformed JSON body' });
      return;
    }
    if (err instanceof AppError) {
      const details = err instanceof ValidationError ? err.details : undefined;
      res.status(err.statusCode).json({ error: err.message, ...(details && { details }) });
      return;
    }
    // Unexpected failure: log the real cause, tell the client nothing about internals.
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
