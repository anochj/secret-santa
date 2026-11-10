export type MemoryEntry =
  | { kind: "sms"; at: string; sender: "participant" | "santa"; body: string }
  | { kind: "call"; at: string; summary: string };

/** The rolling summary, then recent entries, as text for an agent's context. */
export function renderMemory(
  summary: string | null,
  entries: MemoryEntry[],
): string {
  const lines = entries.map((entry) => {
    const day = entry.at.slice(0, 10);
    if (entry.kind === "call") return `[${day} call] ${entry.summary}`;
    const who = entry.sender === "santa" ? "Santa" : "They";
    return `[${day} SMS] ${who}: ${entry.body}`;
  });
  return [
    `Summary so far: ${summary?.trim() || "Nothing yet."}`,
    lines.length > 0
      ? `Recent conversations:\n${lines.join("\n")}`
      : "No conversations yet.",
  ].join("\n\n");
}
