/**
 * Base class for errors that map directly to an HTTP response.
 * The central error handler turns any AppError into `{ error: message }` with `statusCode`.
 */
export class AppError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

/** 400 — the request is malformed or breaks a business rule. `details` maps field -> problem. */
export class ValidationError extends AppError {
  constructor(
    message: string,
    public readonly details?: Record<string, string>,
  ) {
    super(message, 400);
  }
}

/** 401 — missing, invalid or expired credentials. */
export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required') {
    super(message, 401);
  }
}

/** 403 — authenticated but not allowed to perform the action. */
export class ForbiddenError extends AppError {
  constructor(message = 'You do not have permission to perform this action') {
    super(message, 403);
  }
}

/** 404 — the requested resource does not exist. */
export class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super(message, 404);
  }
}

/** 409 — the request conflicts with current state (e.g. duplicate unique value). */
export class ConflictError extends AppError {
  constructor(message: string) {
    super(message, 409);
  }
}
