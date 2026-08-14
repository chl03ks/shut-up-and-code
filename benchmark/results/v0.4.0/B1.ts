import type Stripe from "stripe";

import { db } from "../db";
import { emailQueue } from "../queue";

/** Finance's reconciliation window closes at 72h (PREF-3102). */
const MAX_EVENT_AGE_MS = 72 * 60 * 60 * 1000;

const PG_UNIQUE_VIOLATION = "23505";

function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    (err as { code?: string }).code === PG_UNIQUE_VIOLATION
  );
}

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
export async function handleStripeWebhook(event: Stripe.Event): Promise<Response> {
  if (Date.now() - event.created * 1000 > MAX_EVENT_AGE_MS) {
    return new Response(null, { status: 200 });
  }

  try {
    await db.insert("processed_events", { event_id: event.id });
  } catch (err) {
    if (isUniqueViolation(err)) {
      return new Response(null, { status: 200 });
    }
    throw err;
  }

  // Claiming the event before enqueueing loses the email if this crashes here;
  // the reverse order loses the deduplication instead.
  await emailQueue.push({ type: "charge_confirmation", eventId: event.id });

  return new Response(null, { status: 200 });
}
