import { assertSafeTestDatabaseUrl, describeDatabase } from './testDatabase';

const TEST_URL = 'postgres://kata:s3cr3t@localhost:5432/event_booking_test';
const DEV_URL = 'postgres://kata:s3cr3t@localhost:5432/event_booking';

describe('assertSafeTestDatabaseUrl', () => {
  it('accepts a dedicated test database and returns the URL unchanged', () => {
    expect(assertSafeTestDatabaseUrl(TEST_URL, DEV_URL)).toBe(TEST_URL);
  });

  it('accepts the URL when no development database is configured', () => {
    expect(assertSafeTestDatabaseUrl(TEST_URL, undefined)).toBe(TEST_URL);
  });

  it.each([[undefined], [''], ['   ']])('explains how to configure it when TEST_DATABASE_URL is %j', (value) => {
    expect(() => assertSafeTestDatabaseUrl(value, DEV_URL)).toThrow(/TEST_DATABASE_URL is not set/);
    expect(() => assertSafeTestDatabaseUrl(value, DEV_URL)).toThrow(/\.env\.example/);
  });

  it('rejects a value that is not a PostgreSQL URL', () => {
    expect(() => assertSafeTestDatabaseUrl('not a url', DEV_URL)).toThrow(/not a valid/);
    expect(() => assertSafeTestDatabaseUrl('mysql://localhost/event_booking_test', DEV_URL)).toThrow(
      /postgres/,
    );
  });

  it('refuses to wipe the development database when both URLs name the same database', () => {
    expect(() => assertSafeTestDatabaseUrl(DEV_URL, DEV_URL)).toThrow(/same database as DATABASE_URL/);
  });

  it('recognises the same database even when credentials or query options differ', () => {
    const sameDbOtherCredentials = 'postgres://other:pw@localhost:5432/event_booking_test?sslmode=disable';
    const devForSameDb = 'postgres://kata:s3cr3t@localhost:5432/event_booking_test';

    expect(() => assertSafeTestDatabaseUrl(sameDbOtherCredentials, devForSameDb)).toThrow(
      /same database as DATABASE_URL/,
    );
  });

  it('allows the same database name on a different server', () => {
    expect(() =>
      assertSafeTestDatabaseUrl(
        'postgres://kata@test-db.internal:5432/event_booking_test',
        'postgres://kata@localhost:5432/event_booking_test',
      ),
    ).not.toThrow();
  });

  it('refuses a database whose name does not look like a test database', () => {
    expect(() => assertSafeTestDatabaseUrl('postgres://kata@localhost:5432/event_booking', undefined)).toThrow(
      /name must contain "test"/,
    );
    expect(() => assertSafeTestDatabaseUrl('postgres://kata@localhost:5432/production', undefined)).toThrow(
      /name must contain "test"/,
    );
  });

  it('never puts the password in an error message', () => {
    for (const bad of [DEV_URL, 'postgres://kata:s3cr3t@localhost:5432/event_booking']) {
      try {
        assertSafeTestDatabaseUrl(bad, DEV_URL);
      } catch (error) {
        expect((error as Error).message).not.toContain('s3cr3t');
      }
    }
  });
});

describe('describeDatabase', () => {
  it('shows user, host, port and database without the password', () => {
    expect(describeDatabase(TEST_URL)).toBe('kata@localhost:5432/event_booking_test');
    expect(describeDatabase(TEST_URL)).not.toContain('s3cr3t');
  });

  it('copes with a URL that has no user or port', () => {
    expect(describeDatabase('postgres://localhost/event_booking_test')).toBe('localhost/event_booking_test');
  });
});
