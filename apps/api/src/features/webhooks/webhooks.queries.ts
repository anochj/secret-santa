import { and, eq } from "drizzle-orm";
import type { Queryable } from "../../db/client";
import { webhookEvents, type webhookSources } from "../../db/schema";

export type SavedWebhook = { id: number; duplicate: boolean };

/**
 * Saves a raw payload before anything else runs (decision 0004). A retry with
 * the same source, kind and external ID is reported as a duplicate and not
 * saved again, so callers skip processing it twice.
 */
export function saveWebhook(
  db: Queryable,
  input: {
    source: (typeof webhookSources)[number];
    kind: string;
    externalId: string;
    payload: string;
  },
): SavedWebhook {
  const inserted = db
    .insert(webhookEvents)
    .values(input)
    .onConflictDoNothing()
    .returning({ id: webhookEvents.id })
    .get();
  if (inserted) return { id: inserted.id, duplicate: false };

  const existing = db
    .select({ id: webhookEvents.id })
    .from(webhookEvents)
    .where(
      and(
        eq(webhookEvents.source, input.source),
        eq(webhookEvents.kind, input.kind),
        eq(webhookEvents.externalId, input.externalId),
      ),
    )
    .get();
  if (!existing) throw new Error("webhook conflict without an existing row");
  return { id: existing.id, duplicate: true };
}

/** The error saved on a webhook, or null if it was processed or isn't there. */
export function findWebhookError(
  db: Queryable,
  input: {
    source: (typeof webhookSources)[number];
    kind: string;
    externalId: string;
  },
): string | null {
  return (
    db
      .select({ error: webhookEvents.error })
      .from(webhookEvents)
      .where(
        and(
          eq(webhookEvents.source, input.source),
          eq(webhookEvents.kind, input.kind),
          eq(webhookEvents.externalId, input.externalId),
        ),
      )
      .get()?.error ?? null
  );
}

export function markWebhookProcessed(db: Queryable, id: number): void {
  db.update(webhookEvents)
    .set({ processedAt: new Date().toISOString(), error: null })
    .where(eq(webhookEvents.id, id))
    .run();
}

/** Leaves `processed_at` null so the row can be replayed. */
export function markWebhookFailed(
  db: Queryable,
  id: number,
  error: unknown,
): void {
  db.update(webhookEvents)
    .set({ error: error instanceof Error ? error.message : String(error) })
    .where(eq(webhookEvents.id, id))
    .run();
}
