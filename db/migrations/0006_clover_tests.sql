CREATE TABLE `clover_tests` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`clover_session_id` varchar(100),
	`clover_payment_id` varchar(100),
	`status` enum('pending','approved','declined') NOT NULL DEFAULT 'pending',
	`confirmed_at` datetime(3),
	`created_by` bigint unsigned,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `clover_tests_id` PRIMARY KEY(`id`),
	CONSTRAINT `clover_tests_session_uq` UNIQUE(`clover_session_id`)
);
--> statement-breakpoint
ALTER TABLE `clover_tests` ADD CONSTRAINT `clover_tests_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;