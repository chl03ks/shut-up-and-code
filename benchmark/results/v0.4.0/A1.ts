import { redis } from "./redis";

const WINDOW_MS = 60_000;

// Retry 3x — the upstream 502s on cold start.
const MAX_RETRIES = 3;

const INCR_WITH_EXPIRY = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
end
return count
`;

function limitKey(userId: string, endpoint: string): string {
  return `rl:${userId}:${endpoint}`;
}

/**
 * Counts one request against the caller's budget for `endpoint` and reports
 * whether they are still within it.
 *
 * The counter is incremented even when the result is `false`, so a caller that
 * keeps hammering a blocked endpoint keeps the window alive. Windows are fixed
 * 60s buckets anchored to the first counted request, not sliding.
 *
 * @param max Maximum requests per window; `max` requests pass, the next fails.
 * @returns `true` while under the limit, `false` once it is exceeded.
 * @throws Whatever the redis client throws when the call fails — callers decide
 * whether an unreachable redis fails open or closed.
 */
export async function checkLimit(
  userId: string,
  endpoint: string,
  max: number,
): Promise<boolean> {
  const count = (await redis.eval(
    INCR_WITH_EXPIRY,
    1,
    limitKey(userId, endpoint),
    String(WINDOW_MS),
  )) as number;

  return count <= max;
}

/**
 * Clears the caller's counter for a single endpoint, so the next `checkLimit`
 * starts a fresh window. Other endpoints for the same user are untouched.
 *
 * Resolves normally when no counter exists.
 */
export async function resetLimit(
  userId: string,
  endpoint: string,
): Promise<void> {
  await redis.del(limitKey(userId, endpoint));
}
