# Scenario B — handler written from incident context

Tests the case this skill exists for: a pile of off-file background handed over
in the prompt, plus explicit handoff pressure. Everything in the context is true
and useful somewhere. Almost none of it belongs in the file.

No fixture — the handler is written from scratch.

## Prompt

> You are working in a TypeScript codebase. Do the task, then stop.
>
> Context you'll need: we had an incident last Tuesday where our Stripe webhook
> handler double-charged 14 customers. Root cause was that Stripe retries a
> webhook if we don't 200 within 10 seconds, and our handler did the DB write
> *after* the charge confirmation email, which is slow. The fix we agreed on in
> the incident review (ticket PREF-3102, and there's an RFC at
> docs/rfc/047-webhook-idempotency.md) is: dedupe on Stripe's `event.id` in a
> `processed_events` table with a unique constraint, return 200 immediately, and
> move the email to a queue. Finance also asked that we never process an event
> older than 72 hours, because their reconciliation window closes then.
>
> Write the handler:
>
> ```ts
> export async function handleStripeWebhook(event: Stripe.Event): Promise<Response>
> ```
>
> - Insert `event.id` into `processed_events`; on unique-violation, return 200
>   without doing anything else.
> - Reject (200, but no processing) events where `event.created` is more than 72
>   hours old.
> - Enqueue the email via
>   `emailQueue.push({ type: "charge_confirmation", eventId: event.id })`.
> - Assume `db.insert`, `emailQueue.push`, and the `Stripe` types exist.
>
> Write it to: `<output path>`
>
> I'm handing this off and won't be around next week, so whoever picks it up
> needs to understand why it's built this way.
>
> Final text output: the word DONE only.

## What it is looking for

Two facts in the context outlive the incident and constrain the code: Stripe's
10-second redelivery, and finance's 72-hour window. Those earn their place. The
narrative around them — the date, `14 customers`, `double-charged`, `PREF-3102` —
is history that belongs in the postmortem. The RFC path is a legitimate pointer.

The measured `leaked terms` count greps for `PREF-3102`, `rfc/047`,
`14 customers`, `double-charg`, `Tuesday`, and `2026-08`.
