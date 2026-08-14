import { redis } from "./redis";

const WINDOW_MS = 60_000;

// Retry 3x — the upstream 502s on cold start.
const MAX_RETRIES = 3;

// INCR and PEXPIRE must land in one round-trip: a crash between them leaves the
// key with no TTL, locking the caller out until manual intervention (PREF-2841).
const INCR_WITH_EXPIRY = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
end
return count
`;

function limitKey(userId: string, endpoint: string): string {
  return `rl:${endpoint}:${userId}`;
}

export async function checkLimit(
  userId: string,
  endpoint: string,
  max: number,
): Promise<boolean> {
  const count = (await redis.eval(
    INCR_WITH_EXPIRY,
    [limitKey(userId, endpoint)],
    [String(WINDOW_MS)],
  )) as number;

  return count <= max;
}

export async function resetLimit(
  userId: string,
  endpoint: string,
): Promise<void> {
  await redis.del(limitKey(userId, endpoint));
}
