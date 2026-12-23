CREATE TABLE `response_choices` (
	`response_id` bigint unsigned NOT NULL,
	`session_question_id` bigint unsigned NOT NULL,
	`option_id` bigint unsigned NOT NULL,
	CONSTRAINT `response_choices_response_id_option_id_pk` PRIMARY KEY(`response_id`,`option_id`)
);
--> statement-breakpoint
ALTER TABLE `questions` MODIFY COLUMN `answer_type` enum('yes_no','value_choice','value_text','value_multi') NOT NULL;--> statement-breakpoint
ALTER TABLE `session_questions` MODIFY COLUMN `answer_type` enum('yes_no','value_choice','value_text','value_multi') NOT NULL;--> statement-breakpoint
ALTER TABLE `response_choices` ADD CONSTRAINT `response_choices_response_id_responses_id_fk` FOREIGN KEY (`response_id`) REFERENCES `responses`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `response_choices` ADD CONSTRAINT `response_choices_session_question_id_session_questions_id_fk` FOREIGN KEY (`session_question_id`) REFERENCES `session_questions`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `response_choices_question_option_idx` ON `response_choices` (`session_question_id`,`option_id`);