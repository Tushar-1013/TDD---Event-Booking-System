/**
 * Safety checks for the database the test suite is allowed to wipe.
 *
 * The integration tests run `DROP SCHEMA public CASCADE`, so pointing them at the wrong
 * database would destroy real data. These checks make that mistake impossible instead of
 * merely documented. Error messages never contain the password.
 */

const POSTGRES_PROTOCOLS = ['postgres:', 'postgresql:'];

/** "user@host:port/database", safe to print (no password). */
export function describeDatabase(connectionString: string): string {
  const url = new URL(connectionString);
  const user = url.username ? `${decodeURIComponent(url.username)}@` : '';
  const port = url.port ? `:${url.port}` : '';
  return `${user}${url.hostname}${port}${url.pathname}`;
}

/** Identifies a database by server and name only, ignoring credentials and query options. */
function databaseIdentity(connectionString: string): string | null {
  try {
    const url = new URL(connectionString);
    return `${url.hostname.toLowerCase()}:${url.port || '5432'}/${decodeURIComponent(url.pathname.slice(1))}`;
  } catch {
    return null; // an unparsable DATABASE_URL cannot be compared; the app will report it itself
  }
}

/**
 * Validates TEST_DATABASE_URL and returns it. Throws an actionable error when it is missing,
 * malformed, the same database as DATABASE_URL, or not named like a test database.
 */
export function assertSafeTestDatabaseUrl(
  testUrl: string | undefined,
  developmentUrl: string | undefined,
): string {
  const value = testUrl?.trim();
  if (!value) {
    throw new Error(
      'TEST_DATABASE_URL is not set. Copy backend/.env.example to backend/.env and point ' +
        'TEST_DATABASE_URL at a dedicated, empty test database, for example ' +
        'postgres://USER:PASSWORD@localhost:5432/event_booking_test (create it with: createdb event_booking_test).',
    );
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error('TEST_DATABASE_URL is not a valid URL. Expected postgres://USER:PASSWORD@HOST:5432/DATABASE.');
  }
  if (!POSTGRES_PROTOCOLS.includes(url.protocol)) {
    throw new Error(`TEST_DATABASE_URL must be a postgres:// URL (got "${url.protocol}//").`);
  }

  if (developmentUrl && databaseIdentity(developmentUrl) === databaseIdentity(value)) {
    throw new Error(
      `TEST_DATABASE_URL points at the same database as DATABASE_URL (${describeDatabase(value)}). ` +
        'The tests drop and recreate the public schema, so they would wipe your development data. ' +
        'Use a separate database, for example: createdb event_booking_test',
    );
  }

  const databaseName = decodeURIComponent(url.pathname.slice(1));
  if (!/test/i.test(databaseName)) {
    throw new Error(
      `The database name must contain "test" (got "${databaseName}"). The tests wipe this database, ` +
        'so it must clearly be a throwaway one, for example event_booking_test.',
    );
  }

  return value;
}
