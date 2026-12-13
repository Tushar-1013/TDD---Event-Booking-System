import 'dotenv/config';
import { Client } from 'pg';
import { assertSafeTestDatabaseUrl, describeDatabase } from './helpers/testDatabase';

/**
 * Runs once before the whole suite. If the test database is missing, misconfigured or
 * unreachable, stop right here with one clear message instead of letting every
 * database-backed test fail with its own stack trace.
 */
export default async function globalSetup(): Promise<void> {
  const url = assertSafeTestDatabaseUrl(process.env.TEST_DATABASE_URL, process.env.DATABASE_URL);

  const client = new Client({ connectionString: url, connectionTimeoutMillis: 5000 });
  try {
    await client.connect();
  } catch (error) {
    throw new Error(
      `Cannot connect to the test database ${describeDatabase(url)}: ${(error as Error).message}. ` +
        'Check that PostgreSQL is running, the credentials are right and the database exists ' +
        '(createdb event_booking_test).',
    );
  } finally {
    await client.end().catch(() => undefined);
  }
}
