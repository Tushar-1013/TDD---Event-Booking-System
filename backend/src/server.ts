import 'dotenv/config';
import { createApp } from './app';
import { createServices } from './compositionRoot';
import { createPool } from './db/pool';

/** Reads a required environment variable or stops the process with a clear message. */
function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable ${name} (see backend/.env.example)`);
  }
  return value;
}

const port = Number(process.env.PORT ?? 3000);

const services = createServices(createPool(), {
  jwtSecret: requireEnv('JWT_SECRET'),
  jwtExpiresInSeconds: Number(process.env.JWT_EXPIRES_IN_SECONDS ?? 3600),
  bcryptCost: Number(process.env.BCRYPT_COST ?? 10),
});

createApp(services).listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
});
