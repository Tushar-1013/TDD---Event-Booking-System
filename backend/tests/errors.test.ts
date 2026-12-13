import {
  AppError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '../src/errors';

describe('application errors', () => {
  it.each([
    [ValidationError, 400],
    [UnauthorizedError, 401],
    [ForbiddenError, 403],
    [NotFoundError, 404],
    [ConflictError, 409],
  ])('%p carries HTTP status %i and is an AppError', (ErrorClass, status) => {
    const error = new ErrorClass('boom');

    expect(error).toBeInstanceOf(AppError);
    expect(error).toBeInstanceOf(Error);
    expect(error.statusCode).toBe(status);
    expect(error.message).toBe('boom');
  });

  it('lets ValidationError carry field-level details', () => {
    const error = new ValidationError('Invalid input', { email: 'must be a valid email' });

    expect(error.details).toEqual({ email: 'must be a valid email' });
  });
});
