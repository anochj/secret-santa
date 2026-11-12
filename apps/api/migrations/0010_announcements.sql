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
	CONSTRAINT "scheduled_contacts_kind" CHECK("kind" IN ('welcome', 'callback', 'relay', 'wishlist_nudge', 'recipient_update', 'announcement')),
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
-- Rebuilds messages for the new sender CHECK; nothing references it.
CREATE TABLE `__new_messages` (
	`id` integer PRIMARY KEY NOT NULL,
	`participant_id` integer NOT NULL,
	`channel` text NOT NULL,
	`sender` text NOT NULL,
	`body` text NOT NULL,
	`call_id` integer,
	`sms_sid` text,
	`relay_line` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`participant_id`) REFERENCES `participants`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`call_id`) REFERENCES `calls`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "messages_relay_line" CHECK("relay_line" IN ('my_santa', 'my_giftee')),
	CONSTRAINT "messages_channel" CHECK("channel" IN ('sms', 'call')),
	CONSTRAINT "messages_sender" CHECK("sender" IN ('participant', 'santa', 'organizer')),
	CONSTRAINT "messages_call_id_iff_call" CHECK(("channel" = 'call') = ("call_id" IS NOT NULL)),
	CONSTRAINT "messages_sms_sid_only_sms" CHECK("sms_sid" IS NULL OR "channel" = 'sms')
);
--> statement-breakpoint
INSERT INTO `__new_messages`("id", "participant_id", "channel", "sender", "body", "call_id", "sms_sid", "relay_line", "created_at") SELECT "id", "participant_id", "channel", "sender", "body", "call_id", "sms_sid", "relay_line", "created_at" FROM `messages`;--> statement-breakpoint
DROP TABLE `messages`;--> statement-breakpoint
ALTER TABLE `__new_messages` RENAME TO `messages`;--> statement-breakpoint
CREATE UNIQUE INDEX `messages_smsSid_unique` ON `messages` (`sms_sid`);--> statement-breakpoint
CREATE INDEX `messages_participant` ON `messages` (`participant_id`,`id`);
