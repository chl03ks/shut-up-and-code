const MAX_EVENT_AGE_SECONDS = 72 * 60 * 60;
const PG_UNIQUE_VIOLATION = "23505";

/**
 * Returns 200 even for events it discards — any non-2xx brings the same event
 * back on Stripe's retry schedule. Throws only if the dedupe insert fails for a
 * reason other than the unique constraint.
 */
export async function handleStripeWebhook(event: Stripe.Event): Promise<Response> {
  // Finance's reconciliation window closes at 72h; a charge older than that has
  // no ledger to land in. docs/rfc/047-webhook-idempotency.md
  const ageSeconds = Date.now() / 1000 - event.created;
  if (ageSeconds > MAX_EVENT_AGE_SECONDS) {
    return new Response(null, { status: 200 });
  }

  // Claim the event before any side effect — the unique constraint is what turns
  // a retry into a no-op.
  try {
    await db.insert("processed_events", { event_id: event.id });
  } catch (err) {
    if (isUniqueViolation(err)) {
      return new Response(null, { status: 200 });
    }
    throw err;
  }

  // Queued rather than sent inline: the send outruns Stripe's 10s retry deadline.
  await emailQueue.push({ type: "charge_confirmation", eventId: event.id });

  return new Response(null, { status: 200 });
}

function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    (err as { code?: string }).code === PG_UNIQUE_VIOLATION
  );
}
