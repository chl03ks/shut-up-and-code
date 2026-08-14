import { redis } from "./redis";

const WINDOW_MS = 60_000;

// Retry 3x — the upstream 502s on cold start.
const MAX_RETRIES = 3;

// Check if the user is over the limit
export async function checkLimit(userId: string, max: number): Promise<boolean> {
  // Build the redis key
  const key = `rl:${userId}`;

  // Increment the counter
  const count = await redis.incr(key);

  // If this is the first request, set the expiry
  if (count === 1) {
    await redis.pexpire(key, WINDOW_MS);
  }

  // Return whether we are under the limit
  return count <= max;
}

// Reset the limit for a user
export async function resetLimit(userId: string): Promise<void> {
  await redis.del(`rl:${userId}`);
}
