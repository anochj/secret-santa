import { beforeEach, describe, expect, test } from "bun:test";
import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "../../db/client";
import {
  type EventStatus,
  events,
  pairings,
  participants,
  people,
  wishlistItems,
} from "../../db/schema";
import { createTestDb } from "../../test-utils/db";
import { describeLink } from "./link-description";
import {
  addMyItem,
  myPage,
  removeMyItem,
  setMyPreferences,
} from "./my-page.service";

let db: Db;
const now = new Date("2026-12-01T18:00:00Z");
beforeEach(() => {
  db = createTestDb();
});

let phoneCounter = 0;
/** Asha gives to Bala, Bala to Chitra, Chitra to Asha. */
function loop(status: EventStatus) {
  const eventId = db
    .insert(events)
    .values({ name: "Family Christmas", status, location: "Amma's house" })
    .returning()
    .get().id;
  const add = (name: string, pronunciation?: string) => {
    const phone = `+1416555${String(phoneCounter++).padStart(4, "0")}`;
    const personId = db
      .insert(people)
      .values({ name, phone, pronunciation })
      .returning()
      .get().id;
    return db
      .insert(participants)
      .values({ eventId, personId })
      .returning()
      .get().id;
  };
  const asha = add("Asha");
  const bala = add("Bala");
  const chitra = add("Chitra", "Chit-ra");
  db.insert(pairings)
    .values([
      { eventId, giverId: asha, receiverId: bala },
      { eventId, giverId: bala, receiverId: chitra },
      { eventId, giverId: chitra, receiverId: asha },
    ])
    .run();
  db.insert(wishlistItems)
    .values([
      { participantId: chitra, description: "Hiking socks" },
      { participantId: asha, description: "Asha's secret wish" },
    ])
    .run();
  return { eventId, asha, bala, chitra };
}
function liveItems(participantId: number) {
  return db
    .select({ d: wishlistItems.description })
    .from(wishlistItems)
    .where(
      and(
        eq(wishlistItems.participantId, participantId),
        isNull(wishlistItems.deletedAt),
      ),
    )
    .all()
    .map((r) => r.d);
}

describe("myPage", () => {
  test("shows my own details, with no recipient before Start", () => {
    const { bala } = loop("paired");
    const page = myPage(db, bala);
    expect(page?.name).toBe("Bala");
    expect(page?.event.location).toBe("Amma's house");
    expect(page?.recipient).toBeNull();
    expect(page?.wishlist).toEqual([]);
  });

  test("shows my recipient and their list once active, never my giver", () => {
    const { bala } = loop("active");
    const page = myPage(db, bala);
    // The real name on the web, not the pronunciation alias.
    expect(page?.recipient).toEqual({
      name: "Chitra",
      wishlist: [{ description: "Hiking socks", url: null }],
    });
    const json = JSON.stringify(page);
    expect(json).not.toContain("Asha");
    expect(json).not.toMatch(/giver|receiver/i);
  });
});

describe("changing my things", () => {
  test("adds to my own list, describing a link-only item from its URL", () => {
    const { bala } = loop("active");
    expect(
      addMyItem(
        db,
        bala,
        {
          description: " ",
          url: "https://shop.example.com/products/blue-wool-scarf?ref=abc",
        },
        now,
      ),
    ).toEqual({ ok: true });
    expect(addMyItem(db, bala, { description: "", url: null }, now)).toEqual({
      ok: false,
      message: "Describe the gift, or paste a link.",
    });
    expect(myPage(db, bala)?.wishlist).toMatchObject([
      {
        description: "Blue wool scarf",
        url: "https://shop.example.com/products/blue-wool-scarf?ref=abc",
      },
    ]);
  });

  test("can't remove someone else's item, even by its ID", () => {
    const { bala, chitra } = loop("active");
    const socks = db
      .select({ id: wishlistItems.id })
      .from(wishlistItems)
      .where(eq(wishlistItems.participantId, chitra))
      .get()?.id as number;
    removeMyItem(db, bala, socks, now);
    expect(
      db
        .select()
        .from(wishlistItems)
        .where(isNull(wishlistItems.deletedAt))
        .all(),
    ).toHaveLength(2);

    addMyItem(db, bala, { description: "Book", url: null }, now);
    const mine = myPage(db, bala)?.wishlist[0]?.id as number;
    removeMyItem(db, bala, mine, now);
    expect(myPage(db, bala)?.wishlist).toEqual([]);
    expect(liveItems(chitra)).toEqual(["Hiking socks"]);
  });

  test("updates my own contact method and quiet hours", () => {
    const { bala } = loop("draft");
    setMyPreferences(db, bala, {
      contactPreference: "sms",
      quietHoursStart: "22:30",
      quietHoursEnd: "08:00",
    });
    expect(myPage(db, bala)).toMatchObject({
      contactPreference: "sms",
      quietHoursStart: "22:30",
      quietHoursEnd: "08:00",
    });
  });
});

describe("describeLink", () => {
  test("uses the most readable path segment, else the site", () => {
    expect(
      describeLink("https://www.example.ca/dp/B0123/lego-star-wars-set"),
    ).toBe("Lego star wars set");
    expect(describeLink("https://www.example.com/item/12345")).toBe(
      "Something from example.com",
    );
    expect(describeLink("not a url")).toBe("A gift from a link");
  });
});
