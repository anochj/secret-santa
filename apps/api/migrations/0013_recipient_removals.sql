ALTER TABLE `participants` ADD `recipient_heard_at` text;--> statement-breakpoint
-- Removals before this change aren't announced: everyone welcomed so far
-- counts as having heard their recipient's list now (decision 0026).
UPDATE `participants` SET `recipient_heard_at` = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE `recipient_seen_item_id` IS NOT NULL;
