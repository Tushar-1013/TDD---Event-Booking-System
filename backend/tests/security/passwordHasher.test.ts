import { BcryptPasswordHasher } from '../../src/security/passwordHasher';

describe('BcryptPasswordHasher', () => {
  // Low cost factor keeps the suite fast; production uses the default.
  const hasher = new BcryptPasswordHasher(4);

  it('never returns the plain-text password', async () => {
    const hash = await hasher.hash('S3cret-pass');

    expect(hash).not.toContain('S3cret-pass');
  });

  it('salts: hashing the same password twice gives different hashes', async () => {
    const [a, b] = await Promise.all([hasher.hash('S3cret-pass'), hasher.hash('S3cret-pass')]);

    expect(a).not.toEqual(b);
  });

  it('accepts the correct password', async () => {
    const hash = await hasher.hash('S3cret-pass');

    await expect(hasher.compare('S3cret-pass', hash)).resolves.toBe(true);
  });

  it('rejects a wrong password', async () => {
    const hash = await hasher.hash('S3cret-pass');

    await expect(hasher.compare('wrong-pass', hash)).resolves.toBe(false);
  });
});
