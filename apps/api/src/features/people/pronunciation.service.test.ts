import { beforeEach, describe, expect, spyOn, test } from "bun:test";
import { eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import { people } from "../../db/schema";
import { FakeVoice } from "../../integrations/fakes";
import { createTestDb } from "../../test-utils/db";
import { createPronunciationSync } from "./pronunciation.service";

let db: Db;
let voice: FakeVoice;
beforeEach(() => {
  db = createTestDb();
  voice = new FakeVoice();
});

let phoneCounter = 0;
function addPerson(name: string, pronunciation: string | null) {
  const phone = `+1416555${String(phoneCounter++).padStart(4, "0")}`;
  return db
    .insert(people)
    .values({ name, phone, pronunciation })
    .returning()
    .get().id;
}

describe("createPronunciationSync", () => {
  test("sends every person's rule", async () => {
    addPerson("Thushy", "Thoo-shee");
    addPerson("Bala", null);
    await createPronunciationSync(db, voice)();
    expect(voice.pronunciations).toEqual([
      [{ name: "Thushy", alias: "Thoo-shee" }],
    ]);
  });

  test("makes no call when the rules haven't changed", async () => {
    addPerson("Thushy", "Thoo-shee");
    const sync = createPronunciationSync(db, voice);
    await sync();
    addPerson("Bala", null);
    await sync();
    expect(voice.pronunciations).toHaveLength(1);
  });

  test("clearing the last alias sends an empty list", async () => {
    const id = addPerson("Thushy", "Thoo-shee");
    const sync = createPronunciationSync(db, voice);
    await sync();
    db.update(people)
      .set({ pronunciation: null })
      .where(eq(people.id, id))
      .run();
    await sync();
    expect(voice.pronunciations.at(-1)).toEqual([]);
  });

  test("a failed sync is logged, and the next one retries", async () => {
    const log = spyOn(console, "error").mockImplementation(() => {});
    addPerson("Thushy", "Thoo-shee");
    const sync = createPronunciationSync(db, voice);
    voice.failNext = new Error("ElevenLabs down");
    await sync();
    expect(log).toHaveBeenCalled();
    await sync();
    expect(voice.pronunciations).toEqual([
      [{ name: "Thushy", alias: "Thoo-shee" }],
    ]);
    log.mockRestore();
  });

  test("overlapping syncs run in order and the last sends the latest rules", async () => {
    const id = addPerson("Thushy", "Thoo-shee");
    const sync = createPronunciationSync(db, voice);
    const first = sync();
    db.update(people)
      .set({ pronunciation: "Thu-shee" })
      .where(eq(people.id, id))
      .run();
    await Promise.all([first, sync()]);
    expect(voice.pronunciations.at(-1)).toEqual([
      { name: "Thushy", alias: "Thu-shee" },
    ]);
  });
});
