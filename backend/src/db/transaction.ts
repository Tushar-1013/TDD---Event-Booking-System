import { Pool, PoolClient } from 'pg';

/**
 * Runs `work` inside one database transaction on a dedicated connection.
 * Commits when `work` resolves, rolls back (and rethrows) when it throws, and always
 * returns the connection to the pool.
 */
export async function withTransaction<T>(
  pool: Pool,
  work: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
