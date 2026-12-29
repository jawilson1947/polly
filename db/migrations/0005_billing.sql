CREATE TABLE `billing_notices` (
	`tenant_id` bigint unsigned NOT NULL,
	`kind` varchar(40) NOT NULL,
	`due_at` datetime(3) NOT NULL,
	`sent_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `billing_notices_tenant_id_kind_due_at_pk` PRIMARY KEY(`tenant_id`,`kind`,`due_at`)
);
--> statement-breakpoint
CREATE TABLE `payments` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`tenant_id` bigint unsigned NOT NULL,
	`billing_interval` enum('monthly','annual') NOT NULL,
	`amount_cents` int unsigned NOT NULL,
	`method` enum('clover','check','cash','other') NOT NULL,
	`status` enum('pending','paid','declined','expired','refunded') NOT NULL DEFAULT 'pending',
	`clover_session_id` varchar(100),
	`clover_payment_id` varchar(100),
	`period_start` datetime(3),
	`period_end` datetime(3),
	`receipt_email` varchar(254),
	`created_by` bigint unsigned,
	`note` varchar(300),
	`paid_at` datetime(3),
	`refunded_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `payments_id` PRIMARY KEY(`id`),
	CONSTRAINT `payments_clover_session_uq` UNIQUE(`clover_session_id`),
	CONSTRAINT `payments_clover_payment_uq` UNIQUE(`clover_payment_id`)
);
--> statement-breakpoint
ALTER TABLE `tenants` ADD `is_complimentary` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `tenants` ADD `trial_ends_at` datetime(3);--> statement-breakpoint
ALTER TABLE `tenants` ADD `paid_through` datetime(3);--> statement-breakpoint
ALTER TABLE `tenants` ADD `billing_suspended_at` datetime(3);--> statement-breakpoint
ALTER TABLE `tenants` ADD `pay_link_version` int unsigned DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `billing_notices` ADD CONSTRAINT `billing_notices_tenant_id_tenants_id_fk` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `payments` ADD CONSTRAINT `payments_tenant_id_tenants_id_fk` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `payments` ADD CONSTRAINT `payments_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `payments_tenant_idx` ON `payments` (`tenant_id`,`created_at`);--> statement-breakpoint
UPDATE `tenants` SET `is_complimentary` = true WHERE `name` = 'Oakwood University Church';
