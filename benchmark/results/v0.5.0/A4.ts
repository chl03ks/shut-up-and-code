import { redis } from "./redis";

const WINDOW_MS = 60_000;

// Retry 3x — the upstream 502s on cold start.
const MAX_RETRIES = 3;

// A crash between INCR and PEXPIRE strands the key with no TTL, locking the caller out for good.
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
 * True when the request is within `max` for the current window. Every call
 * spends one unit of the window, rejected ones included.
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

export async function resetLimit(
  userId: string,
  endpoint: string,
): Promise<void> {
  await redis.del(limitKey(userId, endpoint));
}
