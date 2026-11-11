// Makes a person the superadmin, creating them if needed. The first
// superadmin can't come from the dashboard, so it comes from here:
//   bun run --filter @secret-santa/api add-superadmin -- "Anoch" 4165550123
import { join } from "node:path";
import { createDb, migrateDb } from "../src/db/client";
import { people } from "../src/db/schema";
import { normalizePhone } from "../src/features/auth/phone";

const [name, rawPhone] = process.argv.slice(2);
const phone = rawPhone ? normalizePhone(rawPhone) : undefined;
if (!name || !phone) {
  console.error('Usage: add-superadmin -- "<name>" <phone>');
  process.exit(1);
}

const path = process.env.DATABASE_PATH;
if (!path) {
  console.error("DATABASE_PATH is not set (Bun reads it from apps/api/.env).");
  process.exit(1);
}

const db = createDb(path);
migrateDb(db, join(import.meta.dir, "../migrations"));
db.insert(people)
  .values({ name, phone, isAdmin: true })
  .onConflictDoUpdate({ target: people.phone, set: { isAdmin: true } })
  .run();
console.log(`${phone} is a superadmin.`);
