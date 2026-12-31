ALTER TABLE `sessions` ADD `state_version` int unsigned DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `sessions` ADD `slide_shown_at` bigint unsigned;