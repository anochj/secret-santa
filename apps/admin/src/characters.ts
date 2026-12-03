/** The Christmas cast each person is drawn as on the dashboard. */
export const characters = [
  "santa",
  "elf",
  "reindeer",
  "snowman",
  "gingerbread",
  "penguin",
] as const;

export type CharacterName = (typeof characters)[number];

/**
 * Picks someone's character from a stable number (a participant id), so the
 * same person always gets the same face. Neighbours in the list differ.
 */
export function characterFor(seed: number): CharacterName {
  const index =
    ((Math.trunc(seed) % characters.length) + characters.length) %
    characters.length;
  return characters[index] as CharacterName;
}
