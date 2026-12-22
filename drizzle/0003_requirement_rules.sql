CREATE TABLE `application_documents` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`application_id` integer NOT NULL,
	`name` text NOT NULL,
	`type` text NOT NULL,
	`size` integer NOT NULL,
	`content` blob NOT NULL,
	`uploaded_by` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `application_documents_app_idx` ON `application_documents` (`application_id`);--> statement-breakpoint
CREATE TABLE `requirement_rules` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kind` text NOT NULL,
	`level` text NOT NULL,
	`scope` text NOT NULL,
	`scope_id` integer,
	`text_tr` text,
	`text_kmr` text,
	`text_zza` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
ALTER TABLE `applications` ADD `health_note` text;--> statement-breakpoint
ALTER TABLE `applications` ADD `emergency_name` text;--> statement-breakpoint
ALTER TABLE `applications` ADD `emergency_relation` text;--> statement-breakpoint
ALTER TABLE `applications` ADD `emergency_phone` text;--> statement-breakpoint
-- The per-course "health declaration" checkbox becomes a required course-level rule.
INSERT INTO `requirement_rules` (`kind`, `level`, `scope`, `scope_id`) SELECT 'health', 'required', 'course', `id` FROM `courses` WHERE `health_declaration` = 1;--> statement-breakpoint
ALTER TABLE `courses` DROP COLUMN `health_declaration`;