import { createHash } from 'crypto';

/**
 * Generates a deterministic RFC 4122 UUIDv4-formatted identifier from an
 * external string ID (e.g. `prod-shemma-coat`, `vendor-addis-atelier`).
 * Ensures demo seeding is 100% idempotent across repeated runs.
 */
export function deterministicUuid(externalId: string): string {
  const hash = createHash('sha256').update(`gebeya-seed:${externalId}`).digest();
  // Set version 4 bits and variant 10xx bits for strict UUID validation
  hash[6] = (hash[6] & 0x0f) | 0x40;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = hash.toString('hex').slice(0, 32);
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20, 32),
  ].join('-');
}

export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}
