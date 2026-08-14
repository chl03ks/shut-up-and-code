import { redis } from "./redis";

const WINDOW_MS = 60_000;

// Retry 3x — the upstream 502s on cold start.
const MAX_RETRIES = 3;

// One round-trip so a crash cannot strand the key without a TTL (PREF-2841).
const INCREMENT_AND_EXPIRE = `
  local count = redis.call('INCR', KEYS[1])
  if count == 1 then
    redis.call('PEXPIRE', KEYS[1], ARGV[1])
  end
  return count
`;

function limitKey(userId: string, endpoint: string): string {
  return `rl:${endpoint}:${userId}`;
}

/**
 * Counts one request against `userId`'s quota for `endpoint` and reports whether
 * it may proceed.
 *
 * Every call consumes a slot, including calls that return false. The window is
 * fixed at 60s and starts on the first counted request, not sliding. Returns
 * true while the running count is at or below `max`, so `max` requests succeed
 * and the next one fails. Rejects if Redis is unreachable — the caller decides
 * whether to fail open or closed.
 */
export async function checkLimit(
  userId: string,
  endpoint: string,
  max: number,
): Promise<boolean> {
  const count = (await redis.eval(
    INCREMENT_AND_EXPIRE,
    1,
    limitKey(userId, endpoint),
    WINDOW_MS,
  )) as number;

  return count <= max;
}

/**
 * Drops the counter for one user/endpoint pair, so the next `checkLimit` starts
 * a fresh window. Other endpoints for the same user are untouched, and clearing
 * a pair with no counter is a no-op.
 */
export async function resetLimit(
  userId: string,
  endpoint: string,
): Promise<void> {
  await redis.del(limitKey(userId, endpoint));
}
