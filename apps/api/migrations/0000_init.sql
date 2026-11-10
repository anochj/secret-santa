CREATE TABLE `login_codes` (
	`id` integer PRIMARY KEY NOT NULL,
	`phone` text NOT NULL,
	`code_hash` text NOT NULL,
	`expires_at` text NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`used_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "login_codes_attempts" CHECK("login_codes"."attempts" >= 0)
);
--> statement-breakpoint
CREATE INDEX `login_codes_phone` ON `login_codes` (`phone`,`created_at`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` integer PRIMARY KEY NOT NULL,
	`token_hash` text NOT NULL,
	`person_id` integer NOT NULL,
	`expires_at` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`person_id`) REFERENCES `people`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sessions_tokenHash_unique` ON `sessions` (`token_hash`);--> statement-breakpoint
CREATE INDEX `sessions_person` ON `sessions` (`person_id`);--> statement-breakpoint
CREATE TABLE `calls` (
	`id` integer PRIMARY KEY NOT NULL,
	`participant_id` integer NOT NULL,
	`direction` text NOT NULL,
	`twilio_call_sid` text,
	`elevenlabs_conversation_id` text,
	`status` text DEFAULT 'initiated' NOT NULL,
	`scheduled_contact_id` integer,
	`started_at` text,
	`ended_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`participant_id`) REFERENCES `participants`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`scheduled_contact_id`) REFERENCES `scheduled_contacts`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "calls_direction" CHECK("calls"."direction" IN ('inbound', 'outbound')),
	CONSTRAINT "calls_status" CHECK("calls"."status" IN ('initiated', 'in_progress', 'completed', 'no_answer', 'busy', 'voicemail', 'failed'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `calls_twilioCallSid_unique` ON `calls` (`twilio_call_sid`);--> statement-breakpoint
CREATE UNIQUE INDEX `calls_elevenlabsConversationId_unique` ON `calls` (`elevenlabs_conversation_id`);--> statement-breakpoint
CREATE INDEX `calls_participant` ON `calls` (`participant_id`);--> statement-breakpoint
CREATE TABLE `messages` (
	`id` integer PRIMARY KEY NOT NULL,
	`participant_id` integer NOT NULL,
	`channel` text NOT NULL,
	`sender` text NOT NULL,
	`body` text NOT NULL,
	`call_id` integer,
	`sms_sid` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`participant_id`) REFERENCES `participants`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`call_id`) REFERENCES `calls`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "messages_channel" CHECK("messages"."channel" IN ('sms', 'call')),
	CONSTRAINT "messages_sender" CHECK("messages"."sender" IN ('participant', 'santa')),
	CONSTRAINT "messages_call_id_iff_call" CHECK(("messages"."channel" = 'call') = ("messages"."call_id" IS NOT NULL)),
	CONSTRAINT "messages_sms_sid_only_sms" CHECK("messages"."sms_sid" IS NULL OR "messages"."channel" = 'sms')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `messages_smsSid_unique` ON `messages` (`sms_sid`);--> statement-breakpoint
CREATE INDEX `messages_participant` ON `messages` (`participant_id`,`id`);--> statement-breakpoint
CREATE TABLE `relay_messages` (
	`id` integer PRIMARY KEY NOT NULL,
	`pairing_id` integer NOT NULL,
	`direction` text NOT NULL,
	`body` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`delivered_at` text,
	FOREIGN KEY (`pairing_id`) REFERENCES `pairings`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "relay_messages_direction" CHECK("relay_messages"."direction" IN ('giver_to_receiver', 'receiver_to_giver'))
);
--> statement-breakpoint
CREATE INDEX `relay_messages_pairing` ON `relay_messages` (`pairing_id`);--> statement-breakpoint
CREATE TABLE `events` (
	`id` integer PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`event_date` text,
	`gift_deadline` text,
	`location` text,
	`budget_cents` integer,
	`notes` text,
	`previous_event_id` integer,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`previous_event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "events_status" CHECK("events"."status" IN ('draft', 'onboarding', 'paired', 'active', 'archived')),
	CONSTRAINT "events_budget_non_negative" CHECK("events"."budget_cents" >= 0),
	CONSTRAINT "events_previous_not_self" CHECK("events"."previous_event_id" IS NULL OR "events"."previous_event_id" <> "events"."id")
);
--> statement-breakpoint
CREATE TABLE `exclusions` (
	`id` integer PRIMARY KEY NOT NULL,
	`event_id` integer NOT NULL,
	`a_id` integer NOT NULL,
	`b_id` integer NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`event_id`,`a_id`) REFERENCES `participants`(`event_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`event_id`,`b_id`) REFERENCES `participants`(`event_id`,`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "exclusions_ordered" CHECK("exclusions"."a_id" < "exclusions"."b_id")
);
--> statement-breakpoint
CREATE UNIQUE INDEX `exclusions_pair` ON `exclusions` (`event_id`,`a_id`,`b_id`);--> statement-breakpoint
CREATE TABLE `pairings` (
	`id` integer PRIMARY KEY NOT NULL,
	`event_id` integer NOT NULL,
	`giver_id` integer NOT NULL,
	`receiver_id` integer NOT NULL,
	`gift_status` text DEFAULT 'not_bought' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`event_id`,`giver_id`) REFERENCES `participants`(`event_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`event_id`,`receiver_id`) REFERENCES `participants`(`event_id`,`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "pairings_no_self" CHECK("pairings"."giver_id" <> "pairings"."receiver_id"),
	CONSTRAINT "pairings_gift_status" CHECK("pairings"."gift_status" IN ('not_bought', 'bought', 'delivered'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pairings_event_giver` ON `pairings` (`event_id`,`giver_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `pairings_event_receiver` ON `pairings` (`event_id`,`receiver_id`);--> statement-breakpoint
CREATE TABLE `participants` (
	`id` integer PRIMARY KEY NOT NULL,
	`event_id` integer NOT NULL,
	`person_id` integer NOT NULL,
	`contact_preference` text,
	`quiet_hours_start` text DEFAULT '21:00' NOT NULL,
	`quiet_hours_end` text DEFAULT '09:00' NOT NULL,
	`summary` text,
	`onboarded_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`person_id`) REFERENCES `people`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "participants_contact_preference" CHECK("participants"."contact_preference" IN ('call', 'sms', 'important_only')),
	CONSTRAINT "participants_quiet_start_hhmm" CHECK("participants"."quiet_hours_start" GLOB '[0-2][0-9]:[0-5][0-9]' AND "participants"."quiet_hours_start" < '24:00'),
	CONSTRAINT "participants_quiet_end_hhmm" CHECK("participants"."quiet_hours_end" GLOB '[0-2][0-9]:[0-5][0-9]' AND "participants"."quiet_hours_end" < '24:00')
);
--> statement-breakpoint
CREATE INDEX `participants_person` ON `participants` (`person_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `participants_event_person` ON `participants` (`event_id`,`person_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `participants_event_id` ON `participants` (`event_id`,`id`);--> statement-breakpoint
CREATE TABLE `people` (
	`id` integer PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`phone` text NOT NULL,
	`pronunciation` text,
	`is_admin` integer DEFAULT false NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "people_phone_e164" CHECK("people"."phone" GLOB '+[1-9]*' AND substr("people"."phone", 2) NOT GLOB '*[^0-9]*' AND length("people"."phone") BETWEEN 8 AND 16)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `people_phone_unique` ON `people` (`phone`);--> statement-breakpoint
CREATE TABLE `scheduled_contacts` (
	`id` integer PRIMARY KEY NOT NULL,
	`participant_id` integer NOT NULL,
	`kind` text NOT NULL,
	`priority` text DEFAULT 'normal' NOT NULL,
	`dedupe_key` text NOT NULL,
	`payload` text,
	`due_at` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`channel` text,
	`attempts` integer DEFAULT 0 NOT NULL,
	`last_error` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`participant_id`) REFERENCES `participants`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "scheduled_contacts_kind" CHECK("scheduled_contacts"."kind" IN ('onboarding', 'reveal', 'wishlist_nudge', 'deadline_reminder', 'call_confirmation', 'relay')),
	CONSTRAINT "scheduled_contacts_priority" CHECK("scheduled_contacts"."priority" IN ('normal', 'important')),
	CONSTRAINT "scheduled_contacts_channel" CHECK("scheduled_contacts"."channel" IN ('call', 'sms')),
	CONSTRAINT "scheduled_contacts_status" CHECK("scheduled_contacts"."status" IN ('pending', 'in_progress', 'done', 'failed', 'canceled')),
	CONSTRAINT "scheduled_contacts_attempts" CHECK("scheduled_contacts"."attempts" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `scheduled_contacts_dedupeKey_unique` ON `scheduled_contacts` (`dedupe_key`);--> statement-breakpoint
CREATE INDEX `scheduled_contacts_due` ON `scheduled_contacts` (`status`,`due_at`);--> statement-breakpoint
CREATE TABLE `webhook_events` (
	`id` integer PRIMARY KEY NOT NULL,
	`source` text NOT NULL,
	`kind` text NOT NULL,
	`external_id` text NOT NULL,
	`payload` text NOT NULL,
	`received_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`processed_at` text,
	`error` text,
	CONSTRAINT "webhook_events_source" CHECK("webhook_events"."source" IN ('twilio', 'elevenlabs'))
);
--> statement-breakpoint
CREATE INDEX `webhook_events_unprocessed` ON `webhook_events` (`processed_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `webhook_events_dedupe` ON `webhook_events` (`source`,`kind`,`external_id`);--> statement-breakpoint
CREATE TABLE `wishlist_items` (
	`id` integer PRIMARY KEY NOT NULL,
	`participant_id` integer NOT NULL,
	`description` text NOT NULL,
	`url` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`participant_id`) REFERENCES `participants`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `wishlist_items_participant` ON `wishlist_items` (`participant_id`);