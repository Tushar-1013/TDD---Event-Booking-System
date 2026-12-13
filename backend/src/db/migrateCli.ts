import { createPool } from './pool';
import { runMigrations } from './migrate';

/** `npm run migrate` — applies pending migrations to DATABASE_URL. */
async function main(): Promise<void> {
  const pool = createPool();
  try {
    const applied = await runMigrations(pool);
    console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'Database is up to date.');
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
