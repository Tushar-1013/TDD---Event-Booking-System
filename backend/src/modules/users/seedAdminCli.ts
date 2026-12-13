import 'dotenv/config';
import { createPool } from '../../db/pool';
import { AppError } from '../../errors';
import { BcryptPasswordHasher } from '../../security/passwordHasher';
import { PgUserRepository } from './pgUserRepository';
import { seedAdmin } from './seedAdmin';

/**
 * `npm run seed:admin` — creates the first admin from ADMIN_EMAIL / ADMIN_PASSWORD (and an
 * optional ADMIN_NAME). Credentials come from the environment, never from command-line
 * arguments, so the password stays out of shell history and process listings.
 */
async function main(): Promise<void> {
  const { ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME = 'Administrator' } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
    throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD must be set (see backend/.env.example)');
  }

  const pool = createPool();
  try {
    const result = await seedAdmin(
      {
        users: new PgUserRepository(pool),
        hasher: new BcryptPasswordHasher(Number(process.env.BCRYPT_COST ?? 10)),
      },
      { name: ADMIN_NAME, email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
    );
    console.log(
      result.outcome === 'created'
        ? `Admin ${ADMIN_EMAIL} created.`
        : `Admin ${ADMIN_EMAIL} already exists; nothing changed.`,
    );
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  // Print the reason only (validation details are field messages, never the password).
  if (error instanceof AppError) {
    const details = (error as { details?: Record<string, string> }).details;
    console.error(`Could not seed admin: ${error.message}`, details ?? '');
  } else {
    console.error(error instanceof Error ? error.message : error);
  }
  process.exit(1);
});
