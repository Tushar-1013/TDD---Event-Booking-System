import bcrypt from 'bcryptjs';

/** Abstraction over password hashing so services can be tested with a fake. */
export interface PasswordHasher {
  hash(plainText: string): Promise<string>;
  compare(plainText: string, hash: string): Promise<boolean>;
}

/** bcrypt-based hasher. A random salt is generated and embedded in every hash. */
export class BcryptPasswordHasher implements PasswordHasher {
  /** @param costFactor bcrypt work factor; 10 is a sensible production default. */
  constructor(private readonly costFactor = 10) {}

  hash(plainText: string): Promise<string> {
    return bcrypt.hash(plainText, this.costFactor);
  }

  compare(plainText: string, hash: string): Promise<boolean> {
    return bcrypt.compare(plainText, hash);
  }
}
