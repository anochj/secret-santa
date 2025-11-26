import { env } from "cloudflare:workers";
import { drizzle, type DrizzleD1Database } from "drizzle-orm/d1";

let _db: DrizzleD1Database | null = null;

export function getDb(): DrizzleD1Database {
	if (!_db) {
		_db = drizzle(env.prod_secret_santa);
	}
	return _db;
}

// For backwards compatibility - use getter pattern
export const db = new Proxy({} as DrizzleD1Database, {
	get(_, prop) {
		return getDb()[prop as keyof DrizzleD1Database];
	},
});
