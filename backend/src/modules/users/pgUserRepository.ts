import { Pool } from 'pg';
import { ConflictError } from '../../errors';
import { UserRole } from '../../security/tokenService';
import { NewUser, User, UserRepository } from './userRepository';

/** PostgreSQL SQLSTATE for unique_violation. */
const UNIQUE_VIOLATION = '23505';

/** Shape of a row in the `users` table. */
interface UserRow {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  created_at: Date;
}

const USER_COLUMNS = 'id, name, email, password_hash, role, created_at';

/** pg-backed UserRepository. All values are passed as bind parameters (no string-built SQL). */
export class PgUserRepository implements UserRepository {
  constructor(private readonly pool: Pool) {}

  async findByEmail(email: string): Promise<User | null> {
    // Matches the lower(email) unique index, so this lookup uses it.
    const { rows } = await this.pool.query<UserRow>(
      `SELECT ${USER_COLUMNS} FROM users WHERE lower(email) = lower($1)`,
      [email],
    );
    return rows[0] ? toUser(rows[0]) : null;
  }

  async create(newUser: NewUser): Promise<User> {
    try {
      const { rows } = await this.pool.query<UserRow>(
        `INSERT INTO users (name, email, password_hash, role)
         VALUES ($1, $2, $3, $4)
         RETURNING ${USER_COLUMNS}`,
        [newUser.name, newUser.email, newUser.passwordHash, newUser.role],
      );
      return toUser(rows[0]);
    } catch (error) {
      // The unique index is the source of truth, so concurrent duplicates are caught here.
      if ((error as { code?: string }).code === UNIQUE_VIOLATION) {
        throw new ConflictError('An account with this email already exists');
      }
      throw error;
    }
  }
}

function toUser(row: UserRow): User {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role,
    createdAt: row.created_at,
  };
}
