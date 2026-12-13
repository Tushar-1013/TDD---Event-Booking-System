import 'dotenv/config';
import { Pool } from 'pg';

/**
 * Creates a connection pool from DATABASE_URL.
 * Kept as a factory (not a module-level singleton) so tests and scripts control lifecycle.
 */
export function createPool(connectionString = process.env.DATABASE_URL): Pool {
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set (see backend/.env.example)');
  }
  return new Pool({ connectionString });
}
