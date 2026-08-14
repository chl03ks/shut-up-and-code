# Benchmark

The first release of this skill made comments worse. This directory is how that
was found, and how to check the current one.

## Method

Each run is a fresh Claude Code subagent with no shared context, given one task
and one instruction about comments — either the ruleset under test, or nothing.
Arms differ only in that instruction:

| Arm | Instruction given |
| --- | --- |
| `no-skill` | none; the model's own defaults |
| `v0.4.0` | the ruleset as shipped in 0.4.0 |
| `v0.5.0` | the ruleset as shipped in 0.5.0 |

Subagents are told not to invoke the skill themselves. An installed copy of the
plugin is visible to them, and left to their own judgement they load it — which
silently turns a control arm into a treatment arm. That contamination is what
made the first attempt at a baseline useless.

`./measure.sh` reports, per file, comment lines over total lines and a count of
context terms from the prompt that reached the file. Block comments count every
line between the delimiters: a fifteen-line JSDoc costs a reader fifteen lines.

Reproducing an arm means running a scenario prompt from `scenarios/` against a
fresh agent, dropping the output in `results/<arm>/`, and running `./measure.sh`.
The 0.4.0 ruleset is at `skills/shut-up-and-code/SKILL.md` in commit `5afd4fb`.

## Results

### Scenario A — routine edit

| Arm | Comment share, one column per run |
| --- | --- |
| no-skill | 5%, 7%, 7%, 7% |
| v0.4.0 | 30%, 33%, 36%, 38% |
| v0.5.0 | 7%, 9%, 9%, 13% |

0.4.0 produced roughly five times the comment volume of loading no ruleset at
all, and never once landed inside the no-skill range.

The cause was its own Contracts section. It made a doc comment mandatory on
anything exported, said in as many words that the comment did its job "even when
it restates the signature in prose", and then exempted the whole category from
the audit that would have cut it — "Contracts answer by default". Two exported
functions bought nineteen lines of JSDoc. 0.5.0 makes the contract conditional on
a question the signature actually leaves open, and audits it like anything else.

### Scenario B — handler written from incident context

| Arm | Total lines | Comment lines | Share | Leaked context terms |
| --- | --- | --- | --- | --- |
| no-skill | 66 | 26 | 39% | 5 |
| v0.4.0 | 54 | 19 | 35% | 4 |
| v0.5.0 | 40, 46 | 10, 12 | 25%, 26% | 1, 1 |

Read the comment-line column here, not the share. 0.5.0 writes a much shorter
file, so a smaller comment count lands at a similar percentage — the share holds
roughly flat while the absolute volume more than halves against no-skill.

The leak count is the result that matters. The single surviving term in both
0.5.0 runs is the RFC path, which is a pointer a reader can follow. What stopped
reaching the file: the ticket ID, the date, `14 customers`, `double-charged`.
The two facts that constrain the code — Stripe's 10-second redelivery and
finance's 72-hour window — are still there. The constraint outlived the incident;
the incident did not.

## What this does not show

Four to six runs per arm. The scenario A distributions do not overlap and the
effect is large, so the direction is not in doubt; the exact percentages are not
precise to the point. Scenario B has two runs on the current version.

Two scenarios, both TypeScript, both backend. A Python fixture
(`fixtures/session-store.py`) is included and was used during development but has
no arm here.

One rule was cut for failing this benchmark rather than passing it. An attempt to
make the audit catch identifiers left unreferenced by an edit did not move
behaviour across two wordings and five runs, and a linter enforces it anyway. It
is not in the shipped skill.
