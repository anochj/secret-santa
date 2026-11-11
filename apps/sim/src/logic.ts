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

/**
 * The newest lines that fit in `rows` terminal rows at `width` columns,
 * counting each line's wrapping roughly. If even the newest is too tall,
 * its start is shown, cut short, rather than nothing.
 */
export function fitLines(lines: Line[], rows: number, width: number): Line[] {
  const columns = Math.max(10, width);
  const fitted: Line[] = [];
  let used = 0;
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i] as Line;
    const prefix = line.time.length + line.who.length + 3;
    const height = Math.max(
      1,
      Math.ceil((prefix + line.text.length) / columns),
    );
    if (used + height > rows) {
      if (fitted.length === 0 && rows > 0) {
        const room = Math.max(0, rows * columns - prefix - 1);
        fitted.push({ ...line, text: `${line.text.slice(0, room)}…` });
      }
      break;
    }
    used += height;
    fitted.unshift(line);
  }
  return fitted;
}
