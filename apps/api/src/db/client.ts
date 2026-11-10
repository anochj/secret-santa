import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { type BunSQLiteDatabase, drizzle } from "drizzle-orm/bun-sqlite";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import type { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";
import * as schema from "./schema";

export type Db = BunSQLiteDatabase<typeof schema> & { $client: Database };

/** A `Db` or a transaction on it, so queries run inside or outside one. */
export type Queryable = BaseSQLiteDatabase<"sync", void, typeof schema>;

/** Opens a SQLite file (or ":memory:") with the pragmas every connection needs. */
export function createDb(path: string): Db {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const sqlite = new Database(path, { create: true, strict: true });
  sqlite.run("PRAGMA foreign_keys = ON");
  if (path !== ":memory:") sqlite.run("PRAGMA journal_mode = WAL");
  // Must match `casing` in drizzle.config.ts.
  return drizzle({ client: sqlite, schema, casing: "snake_case" });
}

/**
 * Applies committed migrations. The folder is passed in because the entry
 * runs from both src/ and the bundled dist/, which resolve paths differently.
 */
export function migrateDb(db: Db, migrationsFolder: string): void {
  migrate(db, { migrationsFolder });
}
