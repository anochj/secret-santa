import { WEBSITE } from "../../website";
import { SMS_MAX_CHARS } from "../scheduler/recipient-update.service";

/**
 * Pure: a reply Twilio will take. Past its limit the links give way to the
 * website, which has them all, and only then is the text cut.
 */
export function fitSms(text: string): string {
  if (text.length <= SMS_MAX_CHARS) return text;
  const noLinks = text.replace(/https?:\/\/\S+/g, `(link on ${WEBSITE})`);
  if (noLinks.length <= SMS_MAX_CHARS) return noLinks;
  return `${noLinks.slice(0, SMS_MAX_CHARS - 1)}…`;
}

/**
 * Pure: adds the items their recipient took off their list, unless the reply
 * already names each one, so a buyer never misses a removal.
 */
export function withRemovals(text: string, removed: string[]): string {
  const lower = text.toLowerCase();
  const missing = removed.filter((item) => !lower.includes(item.toLowerCase()));
  if (missing.length === 0) return text;
  return `${text}\n\nAlso, the person you're buying for took this off their wishlist: ${missing.join("; ")}.`;
}
