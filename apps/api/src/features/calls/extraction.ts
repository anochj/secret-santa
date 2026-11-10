import { z } from "zod";
import { contactPreferences } from "../../db/schema";
import type { WishlistItem } from "../wishlist/wishlist.queries";

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

/**
 * What the extraction LLM returns. There's no field for whose call it was:
 * every write lands on the caller, whose identity comes from the call row.
 * Nullable rather than optional, for OpenAI's strict structured outputs.
 */
export const extractionSchema = z.object({
  wishlist_add: z.array(
    z.object({
      description: z.string().min(1),
      url: z.string().nullable(),
    }),
  ),
  /** Positions in the numbered wishlist the LLM was shown, not IDs. */
  wishlist_remove: z.array(z.number().int()),
  contact_method: z.enum(contactPreferences).nullable(),
  quiet_hours: z.object({ start: hhmm, end: hhmm }).nullable(),
  /** Santa told them who they're buying for, after the name and privacy checks. */
  revealed: z.boolean(),
  call_summary: z.string(),
  rolling_summary: z.string(),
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
  };
  callSummary: string;
};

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
  };
}

/** The extraction LLM's input: the caller's own data and the transcript. */
export function buildExtractionInput(input: {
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
    `Call language: ${input.language === "ta" ? "Tamil (informal Eelam)" : "English"}`,
    `Caller's current wishlist:\n${list}`,
    `Caller's contact method: ${input.contactPreference ?? "not set"}`,
    `Caller's quiet hours: ${input.quietHours}`,
    `Rolling summary before this call: ${input.summary?.trim() || "none"}`,
    `Transcript:\n${transcript || "(empty)"}`,
  ].join("\n\n");
}
