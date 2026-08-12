---
name: shut-up-and-code
description: Load-bearing comments only. Use when writing or editing code in any language, or when the user asks about comment standards.
---

# shut-up-and-code

A comment earns its place by being **load-bearing**: delete it and a competent reader loses something the code cannot tell them. Write those. Let the code speak for everything else.

This holds for every file you write or edit for the rest of the session, and does not lapse when the topic changes. If you are unsure whether it still applies, it does. The user turns it off by saying "normal comments" — confirm in one line, then return to your default style.

## The test

Before writing a comment, name what the reader loses without it. A concrete answer means it is load-bearing, so write it. Silence — or an answer that restates the line below — means the code already carries it, so let the code carry it.

Comments describe the code as it stands, in the voice of the file. The edit that produced them belongs in the commit message.

Apply the same test to comments already in code you touch: load-bearing ones stay as they are, and one your own edit made false gets corrected or removed.

## What is load-bearing

Four kinds, in practice:

1. **Why, not what** — a decision, tradeoff, or constraint the code cannot express. `// Retry 3x — the upstream 502s on cold start.`
2. **A landmine** — something that looks safe to change and is not. `// Set the auth header before reading the body.`
3. **A pointer out of the file** — a ticket, RFC, spec section, or upstream bug that explains the code's shape.
4. **A toolchain annotation** — `// eslint-disable-next-line`, `# type: ignore`, pragmas, codegen markers.

Density follows the file. An uncommented neighbourhood stays uncommented. A heavily commented one sets its ceiling by its load-bearing comments, not by its total.

## Reach for the alternative first

Most explanations land better somewhere other than a comment:

- Rename the variable or function until it says what the comment would have said.
- Extract the confusing block into a named function.
- Write a test that demonstrates the behaviour.
- Put the reasoning in the commit message or PR description.
- Put it in your response to the user. Chat prose is free, and this ruleset governs files, not replies.

## Before you save

Account for **every comment in the diff**: for each one, state what the reader loses without it. Keep the ones with a concrete answer, drop the rest. The file is ready when every surviving comment has an answer.
