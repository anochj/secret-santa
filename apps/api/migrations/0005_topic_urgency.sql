ALTER TABLE `scheduled_contacts` ADD `urgency` text DEFAULT 'medium' NOT NULL CONSTRAINT "scheduled_contacts_urgency" CHECK("urgency" IN ('low', 'medium', 'high'));--> statement-breakpoint
ALTER TABLE `scheduled_contacts` ADD `last_attempt_at` text;
