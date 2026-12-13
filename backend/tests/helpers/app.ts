import { Pool } from 'pg';
import { createApp } from '../../src/app';
import { createServices } from '../../src/compositionRoot';
import { JwtTokenService } from '../../src/security/tokenService';

export const TEST_JWT_SECRET = 'integration-test-secret-that-is-32-chars-min';

/** Real wiring (Postgres + bcrypt + JWT) with a cheap bcrypt cost so the suite stays fast. */
export function createTestApp(pool: Pool) {
  return createApp(
    createServices(pool, { jwtSecret: TEST_JWT_SECRET, jwtExpiresInSeconds: 3600, bcryptCost: 4 }),
  );
}

/** Token service configured like the test app, for verifying issued tokens. */
export const testTokenService = new JwtTokenService(TEST_JWT_SECRET, 3600);

/** `Authorization` header for a caller with the given role (the token is signed, not looked up). */
export function authHeader(role: 'user' | 'admin', userId = '11111111-1111-4111-8111-111111111111') {
  return { Authorization: `Bearer ${testTokenService.sign({ userId, role })}` };
}
