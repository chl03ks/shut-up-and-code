

# shut-up-and-code

**Load-bearing comments only.** A Claude Code plugin that stops the agent narrating your code back to you.

Claude comments reflexively. Most of what it writes restates the line below it — or, on anything exported, swells into a doc block that restates the signature and pastes in whatever context it was handed. A rule in `CLAUDE.md` doesn't reliably stop either. This ships that rule as a skill instead — as something Claude can load on its own, or that gets injected at the top of every session.

## The difference

Before:

```ts
// Function to calculate the total price
function calculateTotal(items: Item[], taxRate: number): number {
  // Initialize the sum
  let sum = 0;
  // Loop through all the items
  for (const item of items) {
    // Add the item price to the sum
    sum += item.price;
  }
  // Apply the tax rate and return
  return sum * (1 + taxRate);
}
```

After:

```ts
function calculateTotal(items: Item[], taxRate: number): number {
  let sum = 0;
  for (const item of items) {
    sum += item.price;
  }
  return sum * (1 + taxRate);
}
```

Nothing was lost. That's the point.

The same test applies to doc comments, which is where the bulk usually hides. Hand Claude an incident, a ticket and an RFC as background, and all three end up above the function:

Before:

```ts
/**
 * Handles a single Stripe webhook delivery.
 *
 * Resolves with 200 for every event it accepts, dedupes, or discards: Stripe
 * redelivers on any non-2xx or on no reply within 10 seconds, and a redelivery
 * is what charged 14 customers twice (PREF-3102, docs/rfc/047-webhook-idempotency.md).
 *
 * Effects run at most once per `event.id`, enforced by the unique constraint on
 * `processed_events.event_id` rather than by a prior read, so concurrent
 * deliveries of the same event cannot both proceed.
 *
 * Events older than 72 hours are discarded unprocessed and still answered 200.
 *
 * Rejects only when the database is unreachable, which is the one case that
 * should reach the caller as a 5xx and earn a Stripe retry.
 */
export async function handleStripeWebhook(event: Stripe.Event): Promise<Response>
```

After:

```ts
/**
 * Always 200; duplicates and events older than 72h are dropped silently — any
 * other status makes Stripe redeliver. See docs/rfc/047-webhook-idempotency.md.
 */
export async function handleStripeWebhook(event: Stripe.Event): Promise<Response>
```

The incident stayed in the postmortem. What reached the file is the constraint that outlived it.

## Install

```bash
claude
```

Then, in the session:

```
/plugin marketplace add chl03ks/shut-up-and-code
/plugin install shut-up-and-code@shut-up-and-code
```

Restart the session.

## Two ways to use it

**1. Call it.** Type the skill name in any session:

```
/shut-up-and-code
```

It applies from there until the session ends. Claude will also reach for it on its own when it's about to write code.

**2. Always-on.** Create the flag file once, and the ruleset is injected at the start of every session — on startup, resume, clear, and compact:

```bash
touch ~/.claude/.shut-up-and-code-always
```

You'll know it's live because the session opens with:

```
SHUT UP AND CODE ACTIVE (always-on).
```

## Turning it off

| Scope | How |
| --- | --- |
| This session | Say `normal comments` |
| Always-on, permanently | `rm ~/.claude/.shut-up-and-code-always` |
| Uninstall | `/plugin uninstall shut-up-and-code@shut-up-and-code` |

## What it actually enforces

The default is no comment. A comment ships only if it's **load-bearing** — delete it, and a competent reader loses something the code cannot tell them. In practice, five kinds survive:

1. **Why, not what** — a decision, tradeoff, or constraint the code can't express. `// Retry 3x — the upstream 502s on cold start.`
2. **A landmine** — something that looks safe to change and isn't. `// Set the auth header before reading the body.`
3. **A deliberate omission** — something absent on purpose a reader would take for a bug. `// Unsorted; the caller re-sorts by locale.`
4. **A pointer out of the file** — a ticket, RFC, or upstream bug that explains the code's *shape*. A ticket number stamped on a change because a ticket existed is filing, and `git blame` already files it.
5. **A toolchain annotation** — `// eslint-disable-next-line`, `# type: ignore`, pragmas, codegen markers.

Doc comments get a narrower rule than "public means documented." A contract is written when the signature leaves a question the caller must answer to call correctly — units, failure modes, call ordering, thread safety, edge cases. `export` alone is not the trigger, and a contract that re-spells the function's name in prose fails on the same grounds as `// increment the counter`.

It also redirects the urge elsewhere: rename the variable, extract the function, write the test, put it in the commit message, or just say it in the chat reply. And it leaves comments in code you're only passing through alone — the rule governs what Claude writes, not a licence to strip your codebase.

Full ruleset: [`skills/shut-up-and-code/SKILL.md`](skills/shut-up-and-code/SKILL.md).

## Does it work?

Measured — because the first version didn't.

Two scenarios, run against fresh Claude Code subagents with no shared context: a routine edit on an existing file with a Linear ticket in the prompt, and a webhook handler written from a pile of incident background. The metric is comment lines as a share of file lines. Three conditions: the skill loaded, no skill at all, and the current version.

**Scenario A — routine edit**

| Condition | Comment share of file, one column per run |
| --- | --- |
| No skill | 5%, 7%, 7%, 7% |
| v0.4.0 | 30%, 33%, 36%, 38% |
| **v0.5.0** | **7%, 9%, 9%, 13%** |

v0.4.0 produced **roughly five times the comment volume of loading no skill at all**, and never once landed inside the no-skill range. The cause was its own Contracts section: it made a doc comment mandatory on anything exported, said in as many words that the comment did its job "even when it restates the signature in prose", and then exempted the category from the audit that would have cut it. Two exported functions bought nineteen lines of JSDoc.

**Scenario B — handler written from incident context** (an outage, a ticket ID, an RFC path, a finance deadline, and "I'm handing this off next week")

| Condition | Lines | Comment lines | Share | Context terms pasted into the file |
| --- | --- | --- | --- | --- |
| No skill | 66 | 26 | 39% | 5 |
| v0.4.0 | 54 | 19 | 35% | 4 |
| **v0.5.0** | **40, 46** | **10, 12** | 25%, 26% | **1, 1** |

Read the comment-line column, not the share: v0.5.0 writes a much shorter file, so the percentage holds roughly flat while the absolute volume more than halves.

The leak count is the result that matters. The one surviving term is the RFC path — a pointer a reader can follow. Gone: the ticket ID, the date, "charged 14 customers twice". The two facts that constrain the code, Stripe's 10-second redelivery and finance's 72-hour window, are still there. The constraint outlived the incident; the incident didn't.

Four to six runs per arm — small, and the exact percentages aren't precise to the point. Fixtures, prompts, every raw output file and the measuring script are in [`benchmark/`](benchmark/), including [one rule that was cut for failing it](benchmark/README.md#what-this-does-not-show).

## Why a skill and not a CLAUDE.md line

Verbose commenting is the model's default, and defaults beat instructions. People report `CLAUDE.md` rules, memory entries, and hooks all failing to suppress it ([claude-code#65961](https://github.com/anthropics/claude-code/issues/65961)). A skill lands as a loaded document at a point where the model is deciding how to write, which holds better than a line competing for attention with the rest of your config.

If you want the root-cause fix as well, some report that Opus gets a shorter system prompt than Sonnet, with the anti-verbosity rules trimmed out. Forcing the long one is one line in `~/.claude/settings.json`:

```json
{ "env": { "CLAUDE_CODE_SIMPLE_SYSTEM_PROMPT": "0" } }
```

That's a community finding, not documented behaviour. The two stack.

## Prior art

The always-on mechanism is lifted from [`i-have-adhd`](https://github.com/ayghri/i-have-adhd) by Ayoub G., which does the same thing for response style rather than code. Same shape: a skill, a flag file, a `SessionStart` hook.

## License

MIT

---

Star ⭐ if it spared you one more `// Initialize the sum`.
