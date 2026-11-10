import { join } from "node:path";
import { createDb, type Db, migrateDb } from "../db/client";

const migrationsFolder = join(import.meta.dir, "../../migrations");

/** A fresh in-memory SQLite with every migration applied. One per test. */
export function createTestDb(): Db {
  const db = createDb(":memory:");
  migrateDb(db, migrationsFolder);
  return db;
}
