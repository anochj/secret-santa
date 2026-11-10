import { z } from "zod";
import type { Queryable } from "../../db/client";
import { contactPreferences } from "../../db/schema";
import type { LlmTool } from "../../integrations";
import { updatePreferences } from "../participants/participants.queries";
import {
  addWishlistItems,
  listWishlist,
  removeWishlistItems,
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
};

type ToolName = keyof typeof toolSchemas;

const descriptions: Record<ToolName, string> = {
  add_wishlist_item:
    "Add one gift to the sender's own wishlist. If they only sent a link, write a short description from the link.",
  remove_wishlist_item:
    "Remove one item from the sender's own wishlist, by its number in their list.",
  set_contact_method:
    "Set how Santa contacts the sender: call, sms, or important_only (texts, calls only when important).",
  set_quiet_hours:
    "Set the sender's quiet hours as 24-hour Toronto times, e.g. 21:00 to 09:00.",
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
export function runSmsTool(
  db: Queryable,
  participantId: number,
  call: { name: string; arguments: string },
  now: Date,
): string {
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
      const item = listWishlist(db, participantId)[position - 1];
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
  }
}

function wishlistText(db: Queryable, participantId: number): string {
  const items = listWishlist(db, participantId);
  if (items.length === 0) return "Wishlist is now empty.";
  return `Wishlist now: ${items.map((item, i) => `${i + 1}. ${item.description}`).join("; ")}`;
}
