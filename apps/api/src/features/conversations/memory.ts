export type MemoryEntry =
  | {
      kind: "sms";
      at: string;
      sender: "participant" | "santa" | "organizer";
      body: string;
      relayLine: "my_santa" | "my_giftee" | null;
    }
  | { kind: "call"; at: string; summary: string };

/** The rolling summary, then recent entries, as text for an agent's context. */
export function renderMemory(
  summary: string | null,
  entries: MemoryEntry[],
): string {
  const lines = entries.map((entry) => {
    const day = entry.at.slice(0, 10);
    if (entry.kind === "call") return `[${day} call] ${entry.summary}`;
    const who = { santa: "Santa", organizer: "Organizer", participant: "They" }[
      entry.sender
    ];
    // Labelled so the agent knows which line a reply belongs on (decision 0022).
    const line = entry.relayLine
      ? entry.relayLine === "my_santa"
        ? " [from your Secret Santa]"
        : " [from the person you're buying for]"
      : "";
    return `[${day} SMS]${line} ${who}: ${entry.body}`;
  });
  return [
    `Summary so far: ${summary?.trim() || "Nothing yet."}`,
    lines.length > 0
      ? `Recent conversations:\n${lines.join("\n")}`
      : "No conversations yet.",
  ].join("\n\n");
}
