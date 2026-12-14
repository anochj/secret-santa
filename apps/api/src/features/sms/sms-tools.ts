import { z } from "zod";
import type { Db } from "../../db/client";
import { contactPreferences, urgencies } from "../../db/schema";
import type { LlmTool, Sms } from "../../integrations";
import { findRecipientId } from "../pairing/pairing.queries";
import {
  findParticipantProfile,
  updatePreferences,
} from "../participants/participants.queries";
import { sendRelay } from "../relay/relay.service";
import { queueWishlistNudge } from "../scheduler/wishlist-nudge.service";
import {
  addWishlistItems,
  listWishlist,
  removeWishlistItems,
  type WishlistItem,
} from "../wishlist/wishlist.queries";

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

const toolSchemas = {
  add_wishlist_item: z.object({
    description: z.string().min(1),
    url: z.string().nullable(),
  }),
  remove_wishlist_item: z.object({ position: z.number().int() }),
  set_contact_method: z.object({ method: z.enum(contactPreferences) }),
  set_quiet_hours: z.object({ start: hhmm, end: hhmm }),
  message_my_giftee: z.object({
    message: z.string().min(1),
    urgency: z.enum(urgencies),
  }),
  message_my_santa: z.object({
    message: z.string().min(1),
    urgency: z.enum(urgencies),
  }),
  complete_welcome: z.object({}),
  set_surprise_me: z.object({}),
};

type ToolName = keyof typeof toolSchemas;

const descriptions: Record<ToolName, string> = {
  add_wishlist_item:
    "Add one gift the sender wants for themselves to their own wishlist, never a gift they plan to buy for someone else. Call once per item. description is short and plain; if they only sent a link, write it from the link itself (e.g. a product name in the address). url only if they sent a real link, otherwise null.",
  remove_wishlist_item:
    "Remove one item from the sender's own wishlist, by its number in their list.",
  set_contact_method:
    "Set how Santa contacts the sender: call, sms, or important_only (texts, calls only when important).",
  set_quiet_hours:
    'Set when Santa must not contact the sender, as 24-hour Toronto times, e.g. 9pm to 9am is 21:00 to 09:00. If they give only one end ("no texts after 10"), keep the other end of their current quiet hours.',
  message_my_giftee:
    'Anonymously pass a question or answer to the person the sender is buying for (their giftee). Use this for anything that helps the sender pick their gift, like asking them to fill in their wishlist, even if the sender calls that person their "Secret Santa". message is just the content, with no names or phone numbers, clear enough to answer without seeing the chat: name the item it\'s about ("What\'s your shirt size?", "Which scarf on your list do you mean?"). urgency: high if they need an answer within hours ("I\'m at the mall right now"), low if there\'s no rush, otherwise medium.',
  message_my_santa:
    'Anonymously pass a question or answer to the sender\'s own Secret Santa, the secret person buying for them. Use this for anything that helps someone pick a gift for the sender, like their size or what they meant by an item on their own list. message is just the content, with no names or phone numbers, clear enough to answer without seeing the chat ("Size M for the shirt", "The scarf I meant is the blue one"). urgency: high if they need an answer within hours, low if there\'s no rush, otherwise medium.',
  complete_welcome:
    "Record that the sender has had their welcome, so Santa stops calling them for it. Call it once, only when your reply tells them who they're buying for.",
  set_surprise_me:
    'Record that the sender would rather be surprised than make a wishlist. Only if they clearly say they don\'t want to make a wishlist, not a passing "surprise me" about something else. Santa stops asking for ideas, and their Secret Santa sees it while their list is empty. It sends no message; to tell their Secret Santa something, use message_my_santa as well.',
};

export const smsToolDefinitions: LlmTool[] = Object.entries(toolSchemas).map(
  ([name, parameters]) => ({
    name,
    description: descriptions[name as ToolName],
    parameters,
  }),
);

/**
 * Runs one tool call for the sender. The participant is bound here from the
 * sender's number, never taken from the arguments (decision 0001), and the
 * result text holds only their own data, with no IDs.
 */
export async function runSmsTool(
  db: Db,
  sms: Sms,
  participantId: number,
  call: { name: string; arguments: string },
  now: Date,
  /**
   * The wishlist as the model saw it at the start of this turn. Removal
   * positions refer to it, so two removals in one turn don't shift each other.
   */
  seenWishlist?: WishlistItem[],
  /**
   * Called when the model marks the welcome done. The caller records it only
   * once the reply that reveals the recipient has been sent.
   */
  onWelcome?: () => void,
): Promise<string> {
  if (!(call.name in toolSchemas)) return `Unknown tool ${call.name}.`;
  const name = call.name as ToolName;
  let args: unknown;
  try {
    args = JSON.parse(call.arguments);
  } catch {
    return "Invalid arguments: not JSON.";
  }
  const parsed = toolSchemas[name].safeParse(args);
  if (!parsed.success) {
    return `Invalid arguments: ${z.prettifyError(parsed.error)}`;
  }

  switch (name) {
    case "add_wishlist_item": {
      const { description, url } = parsed.data as z.infer<
        typeof toolSchemas.add_wishlist_item
      >;
      addWishlistItems(db, participantId, [
        { description: description.trim(), url: url?.trim() || null },
      ]);
      return `Added. ${wishlistText(db, participantId)}`;
    }
    case "remove_wishlist_item": {
      const { position } = parsed.data as z.infer<
        typeof toolSchemas.remove_wishlist_item
      >;
      const item = (seenWishlist ?? listWishlist(db, participantId))[
        position - 1
      ];
      if (!item)
        return `There's no item ${position}. ${wishlistText(db, participantId)}`;
      removeWishlistItems(db, participantId, [item.id], now);
      return `Removed "${item.description}". ${wishlistText(db, participantId)}`;
    }
    case "set_contact_method": {
      const { method } = parsed.data as z.infer<
        typeof toolSchemas.set_contact_method
      >;
      updatePreferences(db, participantId, { contactPreference: method });
      return `Contact method is now ${method}.`;
    }
    case "set_quiet_hours": {
      const { start, end } = parsed.data as z.infer<
        typeof toolSchemas.set_quiet_hours
      >;
      updatePreferences(db, participantId, {
        quietHoursStart: start,
        quietHoursEnd: end,
      });
      return `Quiet hours are now ${start} to ${end}.`;
    }
    case "message_my_giftee":
    case "message_my_santa": {
      const { message, urgency } = parsed.data as z.infer<
        typeof toolSchemas.message_my_giftee
      >;
      const to = name === "message_my_giftee" ? "my_giftee" : "my_santa";
      const result = await sendRelay(
        db,
        sms,
        { from: participantId, to, body: message, urgency },
        now,
      );
      const who =
        to === "my_giftee"
          ? "the person they're buying for"
          : "their Secret Santa, the one buying for them";
      if (result.ok && result.duplicate)
        return `Not sent again: that exact message was already passed on to ${who} in the last hour.`;
      // It may wait for their quiet hours, so "passed on", not "delivered".
      if (result.ok) return `Passed on to ${who}.`;
      if (result.reason === "not_active")
        return "Not sent: pairings aren't out yet.";
      if (result.reason === "contains_phone")
        return "Not sent: the message has the sender's phone number, which would give them away. Rewrite it without it and try again.";
      if (result.reason === "too_long")
        return "Not sent: the message is too long for one text. Shorten it and try again.";
      return "Not sent: the message mentions the sender's name. Rewrite it without names and try again.";
    }
    case "set_surprise_me": {
      updatePreferences(db, participantId, { surpriseMeAt: now.toISOString() });
      return "Noted: they'd rather be surprised.";
    }
    case "complete_welcome": {
      const blocker = welcomeBlocker(db, participantId);
      if (blocker === "not_drawn") {
        return "Not recorded: names aren't drawn yet, so there's no one to reveal.";
      }
      if (blocker === "already") return "They've already had their welcome.";
      onWelcome?.();
      return "Welcome will be recorded once your reply is sent.";
    }
  }
}

/**
 * Why the sender's welcome can't be recorded, or null if it can: only their
 * own, only once there's a recipient to reveal, and never twice (decision
 * 0026).
 */
export function welcomeBlocker(
  db: Db,
  participantId: number,
): "not_drawn" | "already" | null {
  if (findRecipientId(db, participantId) === undefined) return "not_drawn";
  if (findParticipantProfile(db, participantId)?.onboardedAt) return "already";
  return null;
}

/** Records an SMS welcome, if it still can be. */
export function recordSmsWelcome(
  db: Db,
  participantId: number,
  now: Date,
): void {
  if (welcomeBlocker(db, participantId) !== null) return;
  updatePreferences(db, participantId, { onboardedAt: now.toISOString() });
  queueWishlistNudge(db, participantId);
}

function wishlistText(db: Db, participantId: number): string {
  const items = listWishlist(db, participantId);
  if (items.length === 0) return "Wishlist is now empty.";
  return `Wishlist now: ${items.map((item, i) => `${i + 1}. ${item.description}`).join("; ")}`;
}
