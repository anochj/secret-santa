import { z } from "zod";
import smsPrompt from "../../agents/prompts/sms-agent.md" with { type: "text" };
import smsWelcomePrompt from "../../agents/prompts/sms-welcome.md" with {
  type: "text",
};
import { runSmsAgent } from "../../agents/sms-agent";
import type { Db } from "../../db/client";
import type { Llm, Sms } from "../../integrations";
import type { CallVariables } from "../calls/call-context";
import { buildCallContext } from "../calls/calls.service";
import {
  findCurrentParticipantIdByPhone,
  markRecipientSeen,
} from "../participants/participants.queries";
import { cancelRelayCalls } from "../relay/relay.service";
import {
  recipientSnapshot,
  removedRecipientItems,
} from "../scheduler/recipient-update.service";
import {
  markWebhookFailed,
  markWebhookProcessed,
  saveWebhook,
} from "../webhooks/webhooks.queries";
import { listWishlist, type WishlistItem } from "../wishlist/wishlist.queries";
import { fitSms, withRemovals } from "./fit-sms";
import {
  countIncomingSms,
  countIncomingSmsCapped,
  insertSms,
} from "./sms.queries";
import { recordSmsWelcome, runSmsTool, smsToolDefinitions } from "./sms-tools";

export const UNKNOWN_SENDER_REPLY =
  "Ho ho ho! This is Santa. I don't have you on my list. Ask your organizer to add you!";
export const RESTING_REPLY =
  "Ho ho ho! Santa's resting for today. Text me again tomorrow!";
export const FALLBACK_REPLY =
  "Ho ho ho! My elves dropped your message. Could you send it again in a little while?";

/** Twilio handles these itself (decision 0020); replying to STOP would fail. */
const TWILIO_KEYWORDS = new Set([
  "STOP",
  "STOPALL",
  "UNSUBSCRIBE",
  "CANCEL",
  "END",
  "QUIT",
  "START",
  "UNSTOP",
  "HELP",
  "INFO",
]);

export type SmsLimits = { perPersonPerDay: number; perDay: number };

const DAY_MS = 24 * 60 * 60 * 1000;

const inboundSms = z.object({
  MessageSid: z.string().min(1),
  From: z.string().min(1),
  Body: z.string().default(""),
});

/**
 * Twilio's inbound SMS webhook, after the signature check. Saves the raw
 * params, skips retries, then answers the sender. Identity is the `From`
 * number only (decision 0001).
 */
export async function receiveInboundSms(
  db: Db,
  deps: { sms: Sms; llm: Llm; limits: SmsLimits },
  params: Record<string, string>,
  now: Date,
): Promise<void> {
  const saved = saveInboundSms(db, params, now);
  if (saved) await answerSaved(db, deps, saved, now);
}

/**
 * `receiveInboundSms` that answers each number's texts one at a time, in
 * the order they arrived. Answered side by side, two quick texts would each
 * see the wishlist from before the other changed it, so "remove item 2"
 * could take off the wrong item. Each text is saved before it waits, since
 * Twilio already has its 200. One process (decision 0006), so a promise
 * chain per number is enough.
 */
export function createSmsReceiver(
  db: Db,
  deps: { sms: Sms; llm: Llm; limits: SmsLimits },
) {
  const tails = new Map<string, Promise<void>>();
  return (params: Record<string, string>, now: Date): Promise<void> => {
    const saved = saveInboundSms(db, params, now);
    if (!saved) return Promise.resolve();
    const key = saved.message.From;
    const run = (tails.get(key) ?? Promise.resolve()).then(() =>
      answerSaved(db, deps, saved, now),
    );
    const tail = run.catch(() => {});
    tails.set(key, tail);
    void tail.then(() => {
      if (tails.get(key) === tail) tails.delete(key);
    });
    return run;
  };
}

type SavedSms = { webhookId: number; message: z.infer<typeof inboundSms> };

/** Saves the raw params; undefined for a retry or a payload we can't read. */
function saveInboundSms(
  db: Db,
  params: Record<string, string>,
  now: Date,
): SavedSms | undefined {
  const parsed = inboundSms.safeParse(params);
  const saved = saveWebhook(db, {
    source: "twilio",
    kind: "sms",
    externalId: parsed.success
      ? parsed.data.MessageSid
      : `unparsed:${now.toISOString()}`,
    payload: JSON.stringify(params),
  });
  if (saved.duplicate) return undefined;
  if (!parsed.success) {
    markWebhookFailed(db, saved.id, parsed.error);
    return undefined;
  }
  return { webhookId: saved.id, message: parsed.data };
}

async function answerSaved(
  db: Db,
  deps: { sms: Sms; llm: Llm; limits: SmsLimits },
  saved: SavedSms,
  now: Date,
): Promise<void> {
  try {
    await answerSms(db, deps, saved.message, now);
    markWebhookProcessed(db, saved.webhookId);
  } catch (error) {
    markWebhookFailed(db, saved.webhookId, error);
  }
}

async function answerSms(
  db: Db,
  deps: { sms: Sms; llm: Llm; limits: SmsLimits },
  message: z.infer<typeof inboundSms>,
  now: Date,
): Promise<void> {
  const body = message.Body.trim();
  if (TWILIO_KEYWORDS.has(body.toUpperCase())) return;

  const participantId = findCurrentParticipantIdByPhone(db, message.From);
  if (participantId === undefined) {
    // Fixed text, no LLM, nothing stored against anyone (decision 0018).
    await deps.sms.send({ to: message.From, body: UNKNOWN_SENDER_REPLY });
    return;
  }

  // Context first, so its recent entries don't repeat the message itself.
  const vars = buildCallContext(
    db,
    participantId,
    undefined,
    undefined,
    "full",
  );
  const recipientSeen = recipientSnapshot(db, participantId);
  const removed = removedRecipientItems(db, participantId).map(
    (item) => item.description,
  );
  const context = renderSmsContext(vars);
  // Texting before the welcome call gets the welcome by text (decision 0026).
  const welcome = vars.needs_welcome === "yes" ? `\n\n${smsWelcomePrompt}` : "";
  const isNew = insertSms(db, {
    participantId,
    sender: "participant",
    body,
    smsSid: message.MessageSid,
    now,
  });
  if (!isNew) return;

  // They're reading the thread, so relay calls whose text already reached
  // them aren't needed (decision 0026). A text still held or retrying keeps
  // its call.
  cancelRelayCalls(db, participantId, {
    deliveredBy: now.toISOString(),
    status: "done",
  });

  const reply = async (text: string) => {
    const body = fitSms(text);
    const { sid } = await deps.sms.send({ to: message.From, body });
    insertSms(db, {
      participantId,
      sender: "santa",
      body,
      smsSid: sid,
      now,
    });
  };

  // Count incoming texts, this one included: each gets at most one reply,
  // and they're stored before anything awaits, so texts arriving at once
  // can't all slip under the cap. One past the cap gets the resting reply,
  // then silence.
  const since = new Date(now.getTime() - DAY_MS);
  const { perPersonPerDay, perDay } = deps.limits;
  const mine = countIncomingSms(db, since, participantId);
  // Each person counts only up to what their own cap lets through.
  const everyone = countIncomingSmsCapped(db, since, perPersonPerDay + 1);
  if (mine > perPersonPerDay + 1 || everyone > perDay + 1) return;
  if (mine === perPersonPerDay + 1 || everyone === perDay + 1) {
    await reply(RESTING_REPLY);
    return;
  }

  // The wishlist at the start of each model turn (see runSmsTool).
  const seen = { turn: -1, wishlist: [] as WishlistItem[] };
  let welcomed = false;
  let text: string | null;
  try {
    text = await runSmsAgent({
      llm: deps.llm,
      instructions: `${smsPrompt}${welcome}\n\n# This person\n\n${context}`,
      message: body,
      tools: smsToolDefinitions,
      runTool: (call, turn) => {
        if (turn !== seen.turn) {
          seen.turn = turn;
          seen.wishlist = listWishlist(db, participantId);
        }
        return runSmsTool(
          db,
          deps.sms,
          participantId,
          call,
          now,
          seen.wishlist,
          () => {
            welcomed = true;
          },
        );
      },
    });
  } catch (error) {
    await reply(FALLBACK_REPLY);
    throw error;
  }
  // A removal on their recipient's list is in every reply until they've had
  // it, so they don't buy it (decision 0026).
  await reply(text ? withRemovals(text, removed) : FALLBACK_REPLY);
  // Santa's reply covers the new items on their recipient's list that its
  // context showed (decision 0026).
  if (text && recipientSeen !== undefined) {
    markRecipientSeen(db, participantId, recipientSeen, now);
  }
  // Only now has the reveal reached them; a failed model run or send leaves
  // the welcome to do (decision 0026).
  if (welcomed && text) recordSmsWelcome(db, participantId, now);
}

/** The same scoped context Santa gets on calls, as text for the SMS agent. */
export function renderSmsContext(vars: CallVariables): string {
  const recipient =
    vars.pairing_status === "revealed"
      ? `They're buying for ${vars.recipient_name}. That person's wishlist:\n${vars.recipient_wishlist}`
      : "Pairings aren't out yet, so they don't have a recipient yet.";
  return [
    `Name: ${vars.name}`,
    `Event: ${vars.event_name}. Date: ${vars.event_date}. Gift deadline: ${vars.gift_deadline}. Location: ${vars.location}. Budget: ${vars.budget}. Theme: ${vars.theme}.`,
    `Organizer's notes: ${vars.event_notes}`,
    `Their wishlist:\n${vars.my_wishlist}`,
    `Contact method: ${vars.contact_method}. Quiet hours: ${vars.quiet_hours}.`,
    recipient,
    vars.memory,
  ].join("\n\n");
}
