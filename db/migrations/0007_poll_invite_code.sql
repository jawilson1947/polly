ALTER TABLE `polls` ADD `invite_code` varchar(12);--> statement-breakpoint
ALTER TABLE `polls` ADD CONSTRAINT `polls_invite_code_uq` UNIQUE(`invite_code`);