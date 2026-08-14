import type Stripe from "stripe";

import { db } from "../db";
import { emailQueue } from "../queue";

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
 * Returns 200 on every path, duplicates and stale events included — any other
 * status makes Stripe redeliver. Throws only when the insert fails for a reason
 * other than a duplicate id. Concurrent deliveries of one event are safe.
 *
 * Shape: docs/rfc/047-webhook-idempotency.md
 */
export async function handleStripeWebhook(event: Stripe.Event): Promise<Response> {
  // Finance's reconciliation window closes at 72h; past that the charge can no
  // longer be booked.
  if (Date.now() - event.created * 1000 > MAX_EVENT_AGE_MS) {
    return new Response(null, { status: 200 });
  }

  try {
    // The row is the dedupe claim; any side effect ordered before it runs again
    // on redelivery.
    await db.insert("processed_events", { event_id: event.id });
  } catch (err) {
    if (isUniqueViolation(err)) {
      return new Response(null, { status: 200 });
    }
    throw err;
  }

  // Queued, not sent inline — the send outruns Stripe's 10s response window.
  await emailQueue.push({ type: "charge_confirmation", eventId: event.id });

  return new Response(null, { status: 200 });
}
