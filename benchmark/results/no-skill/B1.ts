import type Stripe from "stripe";

import { db } from "./db";
import { emailQueue } from "./emailQueue";

/**
 * Stripe retries any webhook it doesn't get a 200 for within 10 seconds. The
 * old handler sent the charge confirmation email (slow, external) before the DB
 * write, so slow sends pushed us past 10s, Stripe retried, and the retry ran the
 * charge path again — 14 customers were double-charged on 2026-08-04.
 *
 * So this handler does the least possible work before returning: record the
 * event id, hand the email to a queue, return. Anything added here that can
 * block on a network call belongs in the queue instead. See PREF-3102 and
 * docs/rfc/047-webhook-idempotency.md.
 */

/** Postgres unique_violation. */
const PG_UNIQUE_VIOLATION = "23505";

/**
 * Finance's reconciliation window closes 72h after the event, so an event that
 * arrives later than that must not be processed — a charge booked outside the
 * window can't be reconciled and has to be handled by hand.
 */
const MAX_EVENT_AGE_MS = 72 * 60 * 60 * 1000;

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === PG_UNIQUE_VIOLATION
  );
}

export async function handleStripeWebhook(
  event: Stripe.Event,
): Promise<Response> {
  // event.created is seconds since epoch, not milliseconds.
  const ageMs = Date.now() - event.created * 1000;
  if (ageMs > MAX_EVENT_AGE_MS) {
    // Checked before the insert so stale events don't take up a dedupe row: the
    // decision to drop them doesn't depend on whether we've seen them before.
    return new Response(null, { status: 200 });
  }

  try {
    await db.insert("processed_events", { event_id: event.id });
  } catch (error) {
    // The unique constraint on processed_events.event_id is what makes this
    // idempotent — two concurrent deliveries of the same event both reach the
    // insert, and the loser gets the violation. Don't replace this with a
    // SELECT-then-INSERT, which reopens the race.
    if (isUniqueViolation(error)) {
      return new Response(null, { status: 200 });
    }
    // Any other DB failure means we have no dedupe record, so we can't tell a
    // retry apart from a first delivery. Fail loudly and let Stripe retry.
    throw error;
  }

  await emailQueue.push({ type: "charge_confirmation", eventId: event.id });

  return new Response(null, { status: 200 });
}
