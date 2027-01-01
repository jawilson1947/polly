ALTER TABLE `sessions` ADD `reopened_at` datetime(3);--> statement-breakpoint
ALTER TABLE `sessions` ADD `clear_count` int unsigned DEFAULT 0 NOT NULL;