import { NextFunction, Request, Response } from 'express';
import { AppError, ValidationError } from '../errors';

/**
 * Central Express error handler: turns thrown errors into JSON responses.
 * Must keep the 4-argument signature for Express to treat it as an error handler.
 */
export function errorHandler(
  err: Error & { type?: string },
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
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
}
