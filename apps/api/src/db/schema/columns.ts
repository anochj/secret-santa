import { sql } from "drizzle-orm";
import {
  check,
  integer,
  type SQLiteColumn,
  text,
} from "drizzle-orm/sqlite-core";

/** Same shape as `Date.prototype.toISOString()`: `2026-11-09T12:00:00.000Z`. */
const nowIso = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

export const id = () => integer().primaryKey();

/** UTC ISO string set by SQLite on insert. */
export const createdAt = () => text().notNull().default(nowIso);

/** `CHECK (column IN (...))` for an enum column. Values are code constants. */
export function enumCheck(
  name: string,
  column: SQLiteColumn,
  values: readonly string[],
) {
  const list = sql.raw(values.map((v) => `'${v}'`).join(", "));
  return check(name, sql`${column} IN (${list})`);
}

/** `CHECK` that a Toronto wall-clock time is `HH:MM`, 00:00 to 23:59. */
export function hhmmCheck(name: string, column: SQLiteColumn) {
  return check(
    name,
    sql`${column} GLOB '[0-2][0-9]:[0-5][0-9]' AND ${column} < '24:00'`,
  );
}
