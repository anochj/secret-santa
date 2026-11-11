ALTER TABLE `messages` ADD `relay_line` text CONSTRAINT "messages_relay_line" CHECK("relay_line" IN ('my_santa', 'my_giftee'));
