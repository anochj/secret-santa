import { sql } from "drizzle-orm";
import { check, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { createdAt, id } from "./columns";

/** Humans, kept across years. Phone is the identity key (decision 0003). */
export const people = sqliteTable(
  "people",
  {
    id: id(),
    name: text().notNull(),
    /** E.164, e.g. +14165550123. */
    phone: text().notNull().unique(),
    /** How Santa should say the name. Read as COALESCE(pronunciation, name). */
    pronunciation: text(),
    isAdmin: integer({ mode: "boolean" }).notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    check(
      "people_phone_e164",
      sql`${t.phone} GLOB '+[1-9]*' AND substr(${t.phone}, 2) NOT GLOB '*[^0-9]*' AND length(${t.phone}) BETWEEN 8 AND 16`,
    ),
  ],
);
