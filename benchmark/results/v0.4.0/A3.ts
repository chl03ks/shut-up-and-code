import { redis } from "./redis";

const WINDOW_MS = 60_000;

// Retry 3x — the upstream 502s on cold start.
const MAX_RETRIES = 3;

// PREF-2841: as two round-trips, a crash between INCR and PEXPIRE strands the
// key with no TTL and locks the user out for good.
const INCR_WITH_TTL = `
local count = redis.call("INCR", KEYS[1])
if count == 1 then
  -- Never refreshed mid-window: the window is fixed, not sliding.
  redis.call("PEXPIRE", KEYS[1], ARGV[1])
end
return count
`;

function limitKey(userId: string, endpoint: string): string {
  return `rl:${endpoint}:${userId}`;
}

/**
 * Counts one request against `userId`'s quota for `endpoint` and reports
 * whether they are still within `max`.
 *
 * Quotas are tracked per (user, endpoint) pair, so spending `max` on one
 * endpoint leaves every other endpoint untouched.
 *
 * The window is fixed at WINDOW_MS from the first counted request, not
 * sliding: a caller can spend `max` at the end of one window and `max` again
 * immediately after it rolls. Rejected requests still increment the counter,
 * but never extend the window.
 *
 * Returns true while the count is at or below `max`. Redis errors propagate;
 * this does not fail open.
 */
export async function checkLimit(
  userId: string,
  endpoint: string,
  max: number,
): Promise<boolean> {
  const count = (await redis.eval(
    INCR_WITH_TTL,
    1,
    limitKey(userId, endpoint),
    String(WINDOW_MS),
  )) as number;

  return count <= max;
}

/**
 * Drops `userId`'s counter for `endpoint`, so their next request starts a
 * fresh window. Other endpoints keep their counts. A no-op if no window is
 * currently open.
 */
export async function resetLimit(
  userId: string,
  endpoint: string,
): Promise<void> {
  await redis.del(limitKey(userId, endpoint));
}
