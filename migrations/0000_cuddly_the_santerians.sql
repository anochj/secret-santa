CREATE TABLE `events` (
	`id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))) NOT NULL,
	`title` text NOT NULL,
	`venue` text NOT NULL,
	`date` text NOT NULL,
	`theme` text NOT NULL,
	`budget` integer NOT NULL,
	`information` text DEFAULT '',
	`pairing_complete` integer DEFAULT false NOT NULL,
	`welcome_messages_sent` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE `participants` (
	`phone` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`wishlist` text DEFAULT '[]',
	`conversation` text DEFAULT '[]',
	`giftee_phone` text,
	`giftee_name` text,
	`is_admin` integer DEFAULT false NOT NULL
);
