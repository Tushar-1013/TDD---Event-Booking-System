const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A malformed id can never match a row; checking first avoids Postgres raising a cast error
 * (which would surface as a 500 instead of a clean "not found").
 */
export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}
