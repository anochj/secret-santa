-- Rebuilds scheduled_contacts for the new kind CHECK. foreign_keys=OFF is
-- ignored inside the migrator's transaction, so the DROP would fail while
-- calls.scheduled_contact_id points at it. Park those references in a side
-- table, rebuild, then put them back (data-model.md).
CREATE TABLE `__call_topics` AS SELECT `id`, `scheduled_contact_id` FROM `calls` WHERE `scheduled_contact_id` IS NOT NULL;--> statement-breakpoint
UPDATE `calls` SET `scheduled_contact_id` = NULL WHERE `scheduled_contact_id` IS NOT NULL;--> statement-breakpoint
CREATE TABLE `__new_scheduled_contacts` (
	`id` integer PRIMARY KEY NOT NULL,
	`participant_id` integer NOT NULL,
	`kind` text NOT NULL,
	`urgency` text DEFAULT 'medium' NOT NULL,
	`dedupe_key` text NOT NULL,
	`payload` text,
	`due_at` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`last_attempt_at` text,
	`last_error` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`participant_id`) REFERENCES `participants`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "scheduled_contacts_kind" CHECK("kind" IN ('welcome', 'callback', 'relay', 'wishlist_nudge', 'recipient_update')),
	CONSTRAINT "scheduled_contacts_urgency" CHECK("urgency" IN ('low', 'medium', 'high')),
	CONSTRAINT "scheduled_contacts_status" CHECK("status" IN ('pending', 'done', 'canceled', 'exhausted')),
	CONSTRAINT "scheduled_contacts_attempts" CHECK("attempts" >= 0)
);
--> statement-breakpoint
INSERT INTO `__new_scheduled_contacts`("id", "participant_id", "kind", "urgency", "dedupe_key", "payload", "due_at", "status", "attempts", "last_attempt_at", "last_error", "created_at") SELECT "id", "participant_id", "kind", "urgency", "dedupe_key", "payload", "due_at", "status", "attempts", "last_attempt_at", "last_error", "created_at" FROM `scheduled_contacts`;--> statement-breakpoint
DROP TABLE `scheduled_contacts`;--> statement-breakpoint
ALTER TABLE `__new_scheduled_contacts` RENAME TO `scheduled_contacts`;--> statement-breakpoint
CREATE UNIQUE INDEX `scheduled_contacts_dedupeKey_unique` ON `scheduled_contacts` (`dedupe_key`);--> statement-breakpoint
CREATE INDEX `scheduled_contacts_due` ON `scheduled_contacts` (`status`,`due_at`);--> statement-breakpoint
CREATE INDEX `scheduled_contacts_participant` ON `scheduled_contacts` (`participant_id`,`status`);--> statement-breakpoint
UPDATE `calls` SET `scheduled_contact_id` = (SELECT `scheduled_contact_id` FROM `__call_topics` WHERE `__call_topics`.`id` = `calls`.`id`) WHERE `id` IN (SELECT `id` FROM `__call_topics`);--> statement-breakpoint
DROP TABLE `__call_topics`;--> statement-breakpoint
ALTER TABLE `calls` ADD `recipient_seen_item_id` integer;--> statement-breakpoint
ALTER TABLE `participants` ADD `recipient_seen_item_id` integer;--> statement-breakpoint
-- Anyone already welcomed has heard their recipient's list as it is now.
UPDATE `participants` SET `recipient_seen_item_id` = coalesce((SELECT max(`wishlist_items`.`id`) FROM `pairings` JOIN `wishlist_items` ON `wishlist_items`.`participant_id` = `pairings`.`receiver_id` WHERE `pairings`.`giver_id` = `participants`.`id`), 0) WHERE `onboarded_at` IS NOT NULL;
