import { redis } from "./redis";

const WINDOW_MS = 60_000;

// INCR and PEXPIRE must land together: a crash between them leaves the key
// with no TTL, which locks the caller out until Redis is flushed (PREF-2841).
const INCR_WITH_EXPIRY = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
end
return count
`;

function limitKey(endpoint: string, userId: string): string {
  return `rl:${endpoint}:${userId}`;
}

export async function checkLimit(
  userId: string,
  endpoint: string,
  max: number,
): Promise<boolean> {
  const count = (await redis.eval(
    INCR_WITH_EXPIRY,
    1,
    limitKey(endpoint, userId),
    String(WINDOW_MS),
  )) as number;

  return count <= max;
}

export async function resetLimit(
  userId: string,
  endpoint: string,
): Promise<void> {
  await redis.del(limitKey(endpoint, userId));
}
