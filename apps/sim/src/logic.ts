import type { SimEntry } from "@secret-santa/api/sim";

// Pure logic behind the sim TUI, kept apart from Ink so it can be tested.

export type OpenCall = { conversationId: string; state: "ringing" | "live" };

export type Action =
  | { type: "text"; body: string }
  | { type: "say"; conversationId: string; text: string }
  | { type: "call" }
  | { type: "answer"; conversationId: string }
  | { type: "decline"; conversationId: string }
  | { type: "hangup"; conversationId: string }
  | { type: "skip" }
  | { type: "quit" }
  | { type: "error"; message: string };

/**
 * What the typed line means for the selected person. Plain text is a text
 * to Santa, or something said on a live call; `/…` lines are commands.
 */
export function parseInput(input: string, call?: OpenCall): Action | null {
  const line = input.trim();
  if (!line) return null;
  const ringing = call?.state === "ringing" ? call.conversationId : undefined;
  const live = call?.state === "live" ? call.conversationId : undefined;

  if (!line.startsWith("/")) {
    if (live) return { type: "say", conversationId: live, text: line };
    if (ringing) {
      return {
        type: "error",
        message: "Santa is calling: /answer or /decline first.",
      };
    }
    return { type: "text", body: line };
  }

  switch (line.split(/\s+/)[0]?.toLowerCase()) {
    case "/call":
      if (ringing) return { type: "answer", conversationId: ringing };
      if (live) return { type: "error", message: "Already on a call." };
      return { type: "call" };
    case "/answer":
      return ringing
        ? { type: "answer", conversationId: ringing }
        : { type: "error", message: "Nobody is calling." };
    case "/decline":
      return ringing
        ? { type: "decline", conversationId: ringing }
        : { type: "error", message: "Nobody is calling." };
    case "/hangup":
      return live
        ? { type: "hangup", conversationId: live }
        : { type: "error", message: "Not on a call." };
    case "/skip":
      return { type: "skip" };
    case "/quit":
      return { type: "quit" };
    default:
      return { type: "error", message: `Unknown command ${line}.` };
  }
}

/** The phone `step` places from `current` in the list, wrapping around. */
export function stepPhone(
  phones: string[],
  current: string | undefined,
  step: number,
): string | undefined {
  if (phones.length === 0) return undefined;
  const at = current === undefined ? -1 : phones.indexOf(current);
  if (at === -1) return phones[0];
  return phones[(at + step + phones.length) % phones.length];
}

/** Entries Santa sent to `phone` that came after the first `seen` of them. */
export function unread(log: SimEntry[], phone: string, seen: number): number {
  return Math.max(0, fromSanta(log, phone).length - seen);
}

export function fromSanta(log: SimEntry[], phone: string): SimEntry[] {
  return log.filter(
    (e) =>
      e.phone === phone &&
      (e.kind === "sms_out" ||
        e.kind === "call_ringing" ||
        (e.kind === "call_turn" && e.role === "santa")),
  );
}

export type Line = {
  id: string;
  time: string;
  who: string;
  text: string;
  tone: "santa" | "me" | "event";
};

/** One thread line per entry; `name` is the fake participant being played. */
export function toLine(entry: SimEntry, name: string): Line {
  const time = new Date(entry.at).toLocaleTimeString("en-CA", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const base = { id: entry.id, time };
  switch (entry.kind) {
    case "sms_in":
      return { ...base, who: `${name} (SMS)`, text: entry.body, tone: "me" };
    case "sms_out":
      return { ...base, who: "Santa (SMS)", text: entry.body, tone: "santa" };
    case "call_ringing":
      return {
        ...base,
        who: "📞",
        text: "Santa is calling: /answer or /decline",
        tone: "event",
      };
    case "call_turn":
      return entry.role === "santa"
        ? { ...base, who: "  Santa", text: entry.text, tone: "santa" }
        : { ...base, who: `  ${name}`, text: entry.text, tone: "me" };
    case "call_ended":
      return {
        ...base,
        who: "📞",
        text: entry.how === "declined" ? "Call declined" : "Call ended",
        tone: "event",
      };
  }
}

function rowsFor(length: number, columns: number): number {
  return Math.max(1, Math.ceil(length / columns));
}

/**
 * Terminal rows a thread line takes: each of its own lines (a wishlist sent
 * one item per line, say) wraps on its own, and the first one also carries
 * the time and name in front.
 */
export function heightOf(
  prefix: number,
  text: string,
  columns: number,
): number {
  return text
    .split("\n")
    .reduce(
      (sum, part, i) =>
        sum + rowsFor((i === 0 ? prefix : 0) + part.length, columns),
      0,
    );
}

/** The start of `text` that fits in `rows`, ending in "…". */
function clip(
  prefix: number,
  text: string,
  rows: number,
  columns: number,
): string {
  const kept: string[] = [];
  let used = 0;
  for (const [i, part] of text.split("\n").entries()) {
    const lead = i === 0 ? prefix : 0;
    const left = rows - used;
    if (left <= 0) break;
    // One extra character, so the "…" fits after whichever part comes last.
    const height = rowsFor(lead + part.length + 1, columns);
    if (height <= left) {
      kept.push(part);
      used += height;
      continue;
    }
    kept.push(part.slice(0, Math.max(0, left * columns - lead - 1)));
    break;
  }
  return `${kept.join("\n")}…`;
}

/**
 * The newest lines that fit in `rows` terminal rows at `width` columns,
 * counting wrapping roughly. If even the newest is too tall, its start is
 * shown, cut short, rather than nothing.
 */
export function fitLines(lines: Line[], rows: number, width: number): Line[] {
  const columns = Math.max(10, width);
  const fitted: Line[] = [];
  let used = 0;
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i] as Line;
    const prefix = line.time.length + line.who.length + 3;
    const height = heightOf(prefix, line.text, columns);
    if (used + height > rows) {
      if (fitted.length === 0 && rows > 0) {
        fitted.push({ ...line, text: clip(prefix, line.text, rows, columns) });
      }
      break;
    }
    used += height;
    fitted.unshift(line);
  }
  return fitted;
}
