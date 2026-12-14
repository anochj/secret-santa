import { z } from "zod";
import { contactPreferences, relayLines, urgencies } from "../../db/schema";
import {
  formatTorontoLocal,
  parseTorontoLocal,
} from "../scheduler/toronto-time";
import type { WishlistItem } from "../wishlist/wishlist.queries";

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

/**
 * What the extraction LLM returns. There's no field for whose call it was:
 * every write lands on the caller, whose identity comes from the call row.
 * Nullable rather than optional, for OpenAI's strict structured outputs.
 */
export const extractionSchema = z.object({
  wishlist_add: z
    .array(
      z.object({
        description: z
          .string()
          .min(1)
          .describe("Short, plain English, even if the call was in Tamil."),
        url: z
          .string()
          .nullable()
          .describe(
            "Only if the caller spelled out a real web address, or the item is one from their current wishlist being added again with a new detail: then its link from that list. Otherwise null.",
          ),
      }),
    )
    .describe(
      "Gifts the caller asked to add to their own wishlist, one per item. Not things already on their list, things they only mused about, or gifts they plan to buy for someone else. A size or colour goes in the description of the item it's for, never as an item of its own; for an item already on their list, remove it and add it again with the detail.",
    ),
  /** Positions in the numbered wishlist the LLM was shown, not IDs. */
  wishlist_remove: z
    .array(z.number().int())
    .describe(
      "Numbers from the current wishlist of items the caller clearly asked to remove, or that you're adding again with a new detail such as a size.",
    ),
  contact_method: z
    .enum(contactPreferences)
    .nullable()
    .describe(
      "Only if the caller said how Santa should reach them: call, sms, or important_only (texts, calls only for important things). Otherwise null.",
    ),
  quiet_hours: z
    .object({ start: hhmm, end: hhmm })
    .nullable()
    .describe(
      "Only if the caller said when Santa shouldn't contact them, as 24-hour Toronto HH:MM (9pm to 9am is 21:00 to 09:00). If they gave only one end ('don't call after ten'), keep the other end of their current quiet hours. Otherwise null.",
    ),
  /** Santa told them who they're buying for, after the name and privacy checks. */
  revealed: z
    .boolean()
    .describe(
      "True only if Santa actually told the caller who they're buying for during this call.",
    ),
  spoke_with_them: z
    .boolean()
    .describe(
      "True only if the caller themself talked with Santa. False for voicemail, a call-screening assistant, silence, or someone else answering.",
    ),
  surprise_me: z
    .boolean()
    .describe(
      "True only if the caller clearly said they don't want to make a wishlist and would rather be surprised. Not a passing 'surprise me' about something else.",
    ),
  /** Santa can't text during a call, so the list goes out with the confirmation. */
  text_recipient_list: z
    .boolean()
    .describe(
      "True if the caller asked Santa to text them the wishlist of the person they're buying for, or a link or details from it, or Santa said it would. Otherwise false.",
    ),
  /** When they asked Santa to call back: Toronto `YYYY-MM-DDTHH:MM`. */
  callback_at: z
    .string()
    .nullable()
    .describe(
      "If the caller asked Santa to call back ('call me at 7', 'in a couple of days'), or agreed to a time Santa offered, the earliest time that fits, as Toronto local YYYY-MM-DDTHH:MM, worked out from when the call ended. A day with no time means 18:00 that day. If they asked to be called later with no day or time ('call me later', 'any time'), the next day at 18:00. Otherwise null.",
    ),
  /** Anonymous messages to pass on, by line from the caller's side (decision 0021). */
  relays: z
    .array(
      z.object({
        to: z
          .enum(relayLines)
          .describe(
            "my_giftee for the person they're buying for, my_santa for their own Secret Santa (the one buying for them). Go by what the message is about, not the name the caller used: many say 'my Secret Santa' for the person they're buying for. Anything that helps the caller pick a gift (asking them to add to their wishlist, their size, what they'd like) is my_giftee. Anything that helps someone pick a gift for the caller (what they'd like, their own size, thanks for a gift) is my_santa. An answer goes back to whoever sent the message. If the caller said plainly by role who it's for ('the person I'm buying for', 'whoever's buying for me'), or corrected Santa, follow that over the content; the bare words 'my Secret Santa' don't count. Otherwise follow who Santa said it would go to.",
          ),
        message: z
          .string()
          .min(1)
          .describe(
            "Just the content, in English, with no names or phone numbers, clear enough to answer without hearing the call: name the item it's about ('What's your shirt size?', 'Which scarf on your list do you mean?', 'Size M, and I love blue').",
          ),
        urgency: z
          .enum(urgencies)
          .describe(
            "high if they need an answer within hours ('I'm at the mall'), low if there's no rush, otherwise medium.",
          ),
      }),
    )
    .describe(
      "Anonymous messages the caller asked Santa to pass on to the person they're buying for or to their own Secret Santa. Leave out messages meant for anyone else, even if Santa said it would pass them on, and messages where it isn't clear which of the two they meant.",
    ),
  call_summary: z
    .string()
    .describe(
      "One or two English sentences on what happened this call, from Santa's side ('They added…'). Include anything Santa promised to follow up on.",
    ),
  rolling_summary: z
    .string()
    .describe(
      "The old summary updated with this call, in English, at most about 120 words. Keep what still matters (preferences, open questions, how they like to be spoken to), drop what's stale, and don't list wishlist items.",
    ),
});

export type Extraction = z.infer<typeof extractionSchema>;

export type ExtractionPlan = {
  add: { description: string; url: string | null }[];
  removeIds: number[];
  preferences: {
    contactPreference?: Extraction["contact_method"] & string;
    quietHoursStart?: string;
    quietHoursEnd?: string;
    summary: string;
    onboardedAt?: string;
    surpriseMeAt?: string;
  };
  callSummary: string;
  /** Whether the participant themself spoke, for the call's status. */
  answered: boolean;
  /** A callback they asked for, in the future and within a month. */
  callbackAt: Date | null;
  /** They asked for their recipient's list by text. */
  textRecipientList: boolean;
  relays: Extraction["relays"];
};

const MAX_CALLBACK_MS = 31 * 24 * 60 * 60 * 1000;

/**
 * Pure: turns the LLM's output into writes for the caller. Removal positions
 * map onto the caller's own list, so they can't touch anyone else's items.
 * A reveal only counts while the event is active and they have a recipient.
 */
export function planExtraction(input: {
  extraction: Extraction;
  wishlist: WishlistItem[];
  canReveal: boolean;
  alreadyOnboarded: boolean;
  now: Date;
}): ExtractionPlan {
  const { extraction } = input;
  const removeIds = [...new Set(extraction.wishlist_remove)]
    .map((position) => input.wishlist[position - 1]?.id)
    .filter((id): id is number => id !== undefined);

  const preferences: ExtractionPlan["preferences"] = {
    summary: extraction.rolling_summary.trim(),
  };
  if (extraction.contact_method) {
    preferences.contactPreference = extraction.contact_method;
  }
  if (extraction.quiet_hours) {
    preferences.quietHoursStart = extraction.quiet_hours.start;
    preferences.quietHoursEnd = extraction.quiet_hours.end;
  }
  if (extraction.surprise_me) {
    preferences.surpriseMeAt = input.now.toISOString();
  }
  if (extraction.revealed && input.canReveal && !input.alreadyOnboarded) {
    preferences.onboardedAt = input.now.toISOString();
  }

  return {
    add: extraction.wishlist_add.map((item) => ({
      description: item.description.trim(),
      url: item.url?.trim() || null,
    })),
    removeIds,
    preferences,
    callSummary: extraction.call_summary.trim(),
    answered: extraction.spoke_with_them,
    callbackAt: callbackTime(extraction.callback_at, input.now),
    textRecipientList: extraction.text_recipient_list,
    relays: extraction.relays.filter((r) => r.message.trim()),
  };
}

function callbackTime(value: string | null, now: Date): Date | null {
  const at = value ? parseTorontoLocal(value) : undefined;
  if (!at) return null;
  const ahead = at.getTime() - now.getTime();
  return ahead > 0 && ahead <= MAX_CALLBACK_MS ? at : null;
}

/** The extraction LLM's input: the caller's own data and the transcript. */
export function buildExtractionInput(input: {
  now: Date;
  language: "en" | "ta";
  wishlist: WishlistItem[];
  contactPreference: string | null;
  quietHours: string;
  summary: string | null;
  transcript: { sender: "participant" | "santa"; body: string }[];
}): string {
  const list =
    input.wishlist.length === 0
      ? "empty"
      : input.wishlist
          .map(
            (item, i) =>
              `${i + 1}. ${item.description}${item.url ? ` (${item.url})` : ""}`,
          )
          .join("\n");
  const transcript = input.transcript
    .map(
      (turn) => `${turn.sender === "santa" ? "Santa" : "Caller"}: ${turn.body}`,
    )
    .join("\n");
  return [
    `Call ended at (Toronto time): ${formatTorontoLocal(input.now)}`,
    `Call language: ${input.language === "ta" ? "Tamil (informal Eelam)" : "English"}`,
    `Caller's current wishlist:\n${list}`,
    `Caller's contact method: ${input.contactPreference ?? "not set"}`,
    `Caller's quiet hours: ${input.quietHours}`,
    `Rolling summary before this call: ${input.summary?.trim() || "none"}`,
    `Transcript:\n${transcript || "(empty)"}`,
  ].join("\n\n");
}
