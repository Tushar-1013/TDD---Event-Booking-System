import { Pool } from 'pg';
import { ConflictError } from '../../src/errors';
import { PgUserRepository } from '../../src/modules/users/pgUserRepository';
import { createTestPool, resetDatabase, truncateAll } from '../helpers/db';

const newUser = { name: 'Jane Doe', email: 'jane@example.com', passwordHash: 'hash-1', role: 'user' as const };

describe('PgUserRepository', () => {
  let pool: Pool;
  let repository: PgUserRepository;

  beforeAll(async () => {
    pool = createTestPool();
    await resetDatabase(pool);
    repository = new PgUserRepository(pool);
  });
  beforeEach(() => truncateAll(pool));
  afterAll(() => pool.end());

  describe('create', () => {
    it('persists the user and returns it with a generated id and timestamp', async () => {
      const user = await repository.create(newUser);

      expect(user).toMatchObject(newUser);
      expect(user.id).toMatch(/^[0-9a-f-]{36}$/);
      expect(user.createdAt).toBeInstanceOf(Date);
    });

    it('can store an admin', async () => {
      const admin = await repository.create({ ...newUser, role: 'admin' });

      expect(admin.role).toBe('admin');
    });

    it('translates a duplicate email (any case) into a ConflictError', async () => {
      await repository.create(newUser);

      await expect(repository.create({ ...newUser, email: 'JANE@example.com' })).rejects.toThrow(
        ConflictError,
      );
    });

    it('resolves a simultaneous duplicate registration to exactly one winner', async () => {
      const results = await Promise.allSettled([
        repository.create(newUser),
        repository.create(newUser),
      ]);

      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      const failure = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
      expect(failure.reason).toBeInstanceOf(ConflictError);
    });
  });

  describe('findByEmail', () => {
    it('finds a user by email ignoring case', async () => {
      const created = await repository.create(newUser);

      const found = await repository.findByEmail('JANE@Example.com');

      expect(found).toEqual(created);
    });

    it('resolves to null when nobody has that email', async () => {
      await expect(repository.findByEmail('ghost@example.com')).resolves.toBeNull();
    });

    it('is safe against SQL injection in the email value', async () => {
      await repository.create(newUser);

      await expect(repository.findByEmail("' OR '1'='1")).resolves.toBeNull();
    });
  });
});
