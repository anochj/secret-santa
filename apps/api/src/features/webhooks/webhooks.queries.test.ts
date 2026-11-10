import { beforeEach, describe, expect, test } from "bun:test";
import type { Db } from "../../db/client";
import { webhookEvents } from "../../db/schema";
import { createTestDb } from "../../test-utils/db";
import {
  markWebhookFailed,
  markWebhookProcessed,
  saveWebhook,
} from "./webhooks.queries";

let db: Db;
beforeEach(() => {
  db = createTestDb();
});

const hook = {
  source: "elevenlabs" as const,
  kind: "post_call",
  externalId: "conv_1",
  payload: "{}",
};

describe("saveWebhook", () => {
  test("saves once and reports a retry as a duplicate of the same row", () => {
    const first = saveWebhook(db, hook);
    const retry = saveWebhook(db, { ...hook, payload: '{"retry":true}' });
    expect(first.duplicate).toBe(false);
    expect(retry).toEqual({ id: first.id, duplicate: true });
    expect(db.select().from(webhookEvents).all()).toHaveLength(1);
  });

  test("the same external ID under another kind or source is not a duplicate", () => {
    saveWebhook(db, hook);
    expect(saveWebhook(db, { ...hook, kind: "call_start" }).duplicate).toBe(
      false,
    );
    expect(saveWebhook(db, { ...hook, source: "twilio" }).duplicate).toBe(
      false,
    );
  });

  test("failed rows keep processed_at null; processed rows clear the error", () => {
    const { id } = saveWebhook(db, hook);
    markWebhookFailed(db, id, new Error("LLM timeout"));
    let row = db.select().from(webhookEvents).get();
    expect(row?.processedAt).toBeNull();
    expect(row?.error).toBe("LLM timeout");

    markWebhookProcessed(db, id);
    row = db.select().from(webhookEvents).get();
    expect(row?.processedAt).not.toBeNull();
    expect(row?.error).toBeNull();
  });
});
