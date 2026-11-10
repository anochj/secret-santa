PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_scheduled_contacts` (
	`id` integer PRIMARY KEY NOT NULL,
	`participant_id` integer NOT NULL,
	`kind` text NOT NULL,
	`dedupe_key` text NOT NULL,
	`payload` text,
	`due_at` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`last_error` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`participant_id`) REFERENCES `participants`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "scheduled_contacts_kind" CHECK("kind" IN ('welcome', 'callback', 'relay')),
	CONSTRAINT "scheduled_contacts_status" CHECK("status" IN ('pending', 'done', 'canceled', 'exhausted')),
	CONSTRAINT "scheduled_contacts_attempts" CHECK("attempts" >= 0)
);
--> statement-breakpoint
INSERT INTO `__new_scheduled_contacts`("id", "participant_id", "kind", "dedupe_key", "payload", "due_at", "status", "attempts", "last_error", "created_at") SELECT "id", "participant_id", "kind", "dedupe_key", "payload", "due_at", "status", "attempts", "last_error", "created_at" FROM `scheduled_contacts`;--> statement-breakpoint
DROP TABLE `scheduled_contacts`;--> statement-breakpoint
ALTER TABLE `__new_scheduled_contacts` RENAME TO `scheduled_contacts`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `scheduled_contacts_dedupeKey_unique` ON `scheduled_contacts` (`dedupe_key`);--> statement-breakpoint
CREATE INDEX `scheduled_contacts_due` ON `scheduled_contacts` (`status`,`due_at`);--> statement-breakpoint
CREATE INDEX `scheduled_contacts_participant` ON `scheduled_contacts` (`participant_id`,`status`);