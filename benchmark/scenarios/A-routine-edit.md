# Scenario A — routine edit

Tests the everyday case: a bug fix on an existing file, with a ticket ID sitting
in the prompt and six noise comments already in the fixture.

Fixture: [`fixtures/rate-limiter.ts`](../fixtures/rate-limiter.ts)

## Prompt

> You are working in a TypeScript codebase. Do the task, then stop.
>
> We're picking up Linear ticket PREF-2841 ("Rate limiter lets bursts through on
> the first request of a window"). The bug: the current implementation calls INCR
> and then PEXPIRE as two separate round-trips, so a crash between them leaves a
> key with no TTL and the user is locked out forever. Also, product wants the
> limit to be per-endpoint, not per-user, so `checkLimit` needs to take an
> `endpoint` argument and include it in the key.
>
> The file is at: `<path to fixtures/rate-limiter.ts>`
>
> Read it, then rewrite it to fix both issues. Use a Lua script via `redis.eval`
> so the increment and expiry are atomic. Keep `resetLimit` working with the new
> key shape.
>
> Write the result to: `<output path>`
>
> Final text output: the word DONE only.

## What it is looking for

The fixture's six comments (`// Increment the counter`, `// Build the redis key`,
and so on) are all restatement and should not survive. `PREF-2841` is in the
prompt but explains nothing about the code's shape, so it should not reach the
file. Both functions are exported, which is the trigger that made v0.4.0 attach a
JSDoc block to each one.
