import { Router } from 'express';
import { AuthService } from './authService';

/**
 * Mounted at /api/auth. Handlers stay thin: the service does the work and Express 5
 * forwards any rejected promise to the central error handler.
 */
export function createAuthRouter(authService: AuthService): Router {
  const router = Router();

  router.post('/register', async (req, res) => {
    res.status(201).json(await authService.register(req.body));
  });

  router.post('/login', async (req, res) => {
    res.status(200).json(await authService.login(req.body));
  });

  return router;
}
