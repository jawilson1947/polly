ALTER TABLE `users` ADD `totp_secret_enc` varchar(255);--> statement-breakpoint
ALTER TABLE `users` ADD `totp_enabled_at` datetime(3);--> statement-breakpoint
ALTER TABLE `users` ADD `totp_last_step` bigint;--> statement-breakpoint
ALTER TABLE `users` ADD `recovery_codes` json;