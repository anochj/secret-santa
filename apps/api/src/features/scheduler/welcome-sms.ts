import { WEBSITE } from "../../website";
import type { CallVariables } from "../calls/call-context";

/** How many of their recipient's wishlist items the welcome text names. */
const WISHLIST_ITEMS = 2;
/**
 * Items have no length limit, so each is cut here. With names and the event
 * name capped at 100, the text stays far under Twilio's 1,600 characters.
 */
const ITEM_MAX_CHARS = 100;

/**
 * After the first missed welcome call (decision 0034). Never includes the
 * pairing (decision 0014). Asks to be saved as a contact, since phones screen
 * or silence unsaved numbers (decision 0023).
 */
export function missedWelcomeSms(eventName: string): string {
  return `Hey, it's Santa! I tried calling you about ${eventName}, but you didn't pick up. Try calling me back on this number! Save it as Santa so my next call gets through.`;
}

/**
 * Pure: the welcome by text, after the second missed call (decision 0034).
 * Built from the same variables as a call, so it holds only the person's own
 * data and their own recipient (decision 0001). The same ground as the SMS
 * agent's welcome: the event, the reveal, a couple of wishlist items, and how
 * they'd like Santa to reach them.
 */
export function welcomeSms(vars: CallVariables): string {
  const items = vars.recipient_wishlist.startsWith("empty")
    ? []
    : vars.recipient_wishlist
        .split("\n")
        .slice(0, WISHLIST_ITEMS)
        .map((line) =>
          clip(line.replace(/^\d+\. /, "").replace(/ \(link saved\)$/, "")),
        );
  const links = vars.recipient_wishlist.includes("(link saved)")
    ? ` Their full list, with links, is on ${WEBSITE}.`
    : "";
  const wishlist =
    items.length > 0
      ? ` A couple of ideas from their list: ${items.join("; ")}.${links}`
      : "";
  return [
    `Ho ho ho! I couldn't catch you by phone, so here's your Secret Santa news for ${vars.event_name}: you're buying for ${vars.recipient_name}!${wishlist}`,
    `Date: ${vars.event_date}. Budget: ${vars.budget}. Gifts due: ${vars.gift_deadline}.`,
    `How should I reach you: calls, texts, or texts with a call only for important things? I stay quiet from ${vars.quiet_hours}; tell me if that doesn't suit you. You can call me any time too!`,
  ].join("\n\n");
}

function clip(text: string): string {
  return text.length > ITEM_MAX_CHARS
    ? `${text.slice(0, ITEM_MAX_CHARS - 1)}…`
    : text;
}
