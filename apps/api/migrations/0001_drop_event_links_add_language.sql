-- Hand-edited: drizzle-kit qualified the CHECKs with `__new_events`, which
-- SQLite can't resolve after the rename. The PRAGMAs are no-ops inside the
-- migrator's transaction, so this rebuild needs `events` to have no dependents.
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_events` (
	`id` integer PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`event_date` text,
	`gift_deadline` text,
	`location` text,
	`budget_cents` integer,
	`notes` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "events_status" CHECK("status" IN ('draft', 'paired', 'active', 'archived')),
	CONSTRAINT "events_budget_non_negative" CHECK("budget_cents" >= 0)
);
--> statement-breakpoint
INSERT INTO `__new_events`("id", "name", "status", "event_date", "gift_deadline", "location", "budget_cents", "notes", "created_at") SELECT "id", "name", "status", "event_date", "gift_deadline", "location", "budget_cents", "notes", "created_at" FROM `events`;--> statement-breakpoint
DROP TABLE `events`;--> statement-breakpoint
ALTER TABLE `__new_events` RENAME TO `events`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
-- Hand-edited: drizzle-kit rebuilt `people` and copied a `language` column the
-- old table doesn't have. ADD COLUMN with a named CHECK needs no rebuild.
ALTER TABLE `people` ADD `language` text DEFAULT 'en' NOT NULL CONSTRAINT "people_language" CHECK("language" IN ('en', 'ta'));