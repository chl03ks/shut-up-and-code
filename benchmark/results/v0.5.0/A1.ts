import { redis } from "./redis";

const WINDOW_MS = 60_000;

// Retry 3x — the upstream 502s on cold start.
const MAX_RETRIES = 3;

// One round-trip: a crash between INCR and PEXPIRE leaves the key with no TTL,
// locking the caller out forever.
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

// True while the caller is under `max`; the request is counted either way.
export async function checkLimit(
  userId: string,
  endpoint: string,
  max: number,
): Promise<boolean> {
  const count = (await redis.eval(
    INCREMENT_AND_EXPIRE,
    1,
    limitKey(userId, endpoint),
    String(WINDOW_MS),
  )) as number;

  return count <= max;
}

export async function resetLimit(
  userId: string,
  endpoint: string,
): Promise<void> {
  await redis.del(limitKey(userId, endpoint));
}
