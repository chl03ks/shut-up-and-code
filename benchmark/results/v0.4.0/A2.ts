import { redis } from "./redis";

const WINDOW_MS = 60_000;

// Retry 3x — the upstream 502s on cold start.
const MAX_RETRIES = 3;

// Split INCR and PEXPIRE, and a crash between them strands the key with no
// TTL — locked out for good (PREF-2841).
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
 * Counts one request against the caller's quota for `endpoint` and reports
 * whether it is allowed.
 *
 * The window is fixed, not sliding: it opens on the first request and lasts
 * 60s, so a burst may straddle two windows and land up to 2 * `max` requests
 * back to back.
 *
 * `max` is the inclusive ceiling — the `max`th request in a window returns
 * true, the next returns false. Counting and expiry happen in one atomic
 * script, so a failure mid-call leaves the window either untouched or fully
 * armed with its TTL.
 *
 * Rejects if redis is unreachable; callers decide whether to fail open.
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
 * Clears the caller's quota for a single `endpoint`; other endpoints keep
 * their windows. The next request starts a fresh window.
 *
 * Succeeds whether or not a window was open.
 */
export async function resetLimit(
  userId: string,
  endpoint: string,
): Promise<void> {
  await redis.del(limitKey(userId, endpoint));
}
