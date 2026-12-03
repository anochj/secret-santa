import type { PronunciationRule } from "../../integrations";

/**
 * Santa's whole pronunciation dictionary, from every person with an alias
 * (decision 0027). Rules match the name exactly as written, and one
 * dictionary serves every call, so two people who share a name share its
 * rule: the earlier person's alias wins.
 */
export function pronunciationRules(
  people: { id: number; name: string; pronunciation: string | null }[],
): PronunciationRule[] {
  const rules = new Map<string, string>();
  for (const person of [...people].sort((a, b) => a.id - b.id)) {
    const name = person.name.trim();
    const alias = person.pronunciation?.trim();
    if (!name || !alias || alias === name || rules.has(name)) continue;
    rules.set(name, alias);
  }
  return [...rules].map(([name, alias]) => ({ name, alias }));
}
