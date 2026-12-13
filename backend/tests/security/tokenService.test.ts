import { UnauthorizedError } from '../../src/errors';
import { JwtTokenService } from '../../src/security/tokenService';

const SECRET = 'a-test-secret-that-is-at-least-32-chars-long';
const payload = { userId: 'user-1', role: 'admin' as const };

describe('JwtTokenService', () => {
  const tokens = new JwtTokenService(SECRET, 3600);

  it('round-trips the user id and role through a signed token', () => {
    const token = tokens.sign(payload);

    expect(tokens.verify(token)).toEqual(payload);
  });

  it('rejects a tampered token', () => {
    const token = tokens.sign(payload);
    const tampered = token.slice(0, -2) + (token.endsWith('aa') ? 'bb' : 'aa');

    expect(() => tokens.verify(tampered)).toThrow(UnauthorizedError);
  });

  it('rejects a token signed with a different secret', () => {
    const foreign = new JwtTokenService('another-secret-that-is-also-32-chars-long!', 3600);

    expect(() => tokens.verify(foreign.sign(payload))).toThrow(UnauthorizedError);
  });

  it('rejects an expired token', () => {
    const expired = new JwtTokenService(SECRET, -10).sign(payload);

    expect(() => tokens.verify(expired)).toThrow(UnauthorizedError);
  });

  it('rejects garbage input', () => {
    expect(() => tokens.verify('not-a-jwt')).toThrow(UnauthorizedError);
  });

  it('refuses to start with a weak secret (fail fast)', () => {
    expect(() => new JwtTokenService('short', 3600)).toThrow(/at least 32/);
  });
});
