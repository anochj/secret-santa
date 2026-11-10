import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";
import { createdAt, id } from "./columns";
import { people } from "./people";

/**
 * SMS login codes (decision 0007). Keyed by phone, not person, so send limits
 * and lockouts apply the same way whether or not the number is an admin's.
 */
export const loginCodes = sqliteTable(
  "login_codes",
  {
    id: id(),
    phone: text().notNull(),
    codeHash: text().notNull(),
    expiresAt: text().notNull(),
    attempts: integer().notNull().default(0),
    usedAt: text(),
    createdAt: createdAt(),
  },
  (t) => [
    index("login_codes_phone").on(t.phone, t.createdAt),
    check("login_codes_attempts", sql`${t.attempts} >= 0`),
  ],
);

export const sessions = sqliteTable(
  "sessions",
  {
    id: id(),
    tokenHash: text().notNull().unique(),
    personId: integer()
      .notNull()
      .references(() => people.id, { onDelete: "cascade" }),
    expiresAt: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_person").on(t.personId)],
);
