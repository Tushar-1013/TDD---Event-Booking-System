/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  // Suites share one real test database, so they must not run in parallel.
  maxWorkers: 1,
  // Fails the whole run once, with one clear message, if the test database is not usable.
  globalSetup: '<rootDir>/tests/globalSetup.ts',
  roots: ['<rootDir>/tests'],
  collectCoverageFrom: ['src/**/*.ts', '!src/server.ts'],
};
