import { UserRole } from '../../security/tokenService';

/** A persisted user, including the password hash (never expose this type over HTTP). */
export interface User {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  createdAt: Date;
}

/** Fields required to create a user; id and createdAt are assigned by the store. */
export type NewUser = Omit<User, 'id' | 'createdAt'>;

/** Persistence boundary for users (Dependency Inversion: services depend on this, not on pg). */
export interface UserRepository {
  /** Case-insensitive lookup. Resolves to null when no user has the email. */
  findByEmail(email: string): Promise<User | null>;
  create(newUser: NewUser): Promise<User>;
}
