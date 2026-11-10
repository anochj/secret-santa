import { expect, test } from "bun:test";
import { createTestDb } from "../test-utils/db";

test("test databases enforce foreign keys", () => {
  const db = createTestDb();
  expect(db.$client.query("PRAGMA foreign_keys").get()).toEqual({
    foreign_keys: 1,
  });
});
