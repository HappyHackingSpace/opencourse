CREATE TABLE `announcements` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`directorate_id` integer,
	`kind` text NOT NULL,
	`title_tr` text NOT NULL,
	`title_kmr` text,
	`title_zza` text,
	`body_tr` text NOT NULL,
	`body_kmr` text,
	`body_zza` text,
	`date` text NOT NULL,
	`location` text,
	`published` integer DEFAULT true NOT NULL,
	`created_by` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`directorate_id`) REFERENCES `directorates`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `applications` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`number` text NOT NULL,
	`person_id` integer NOT NULL,
	`group_id` integer NOT NULL,
	`channel` text NOT NULL,
	`entered_by` integer,
	`status` text NOT NULL,
	`queue_no` integer,
	`lottery_rank` integer,
	`contact_phone` text NOT NULL,
	`phone_verified` integer DEFAULT false NOT NULL,
	`id_seen` integer DEFAULT false NOT NULL,
	`guardian_id` integer,
	`health_declared` integer DEFAULT false NOT NULL,
	`education_confirmed` integer DEFAULT false NOT NULL,
	`invited_at` integer,
	`invite_expires_at` integer,
	`cancel_reason` text,
	`cancelled_at` integer,
	`cancelled_by` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`person_id`) REFERENCES `persons`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`group_id`) REFERENCES `groups`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`guardian_id`) REFERENCES `persons`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `applications_number_unique` ON `applications` (`number`);--> statement-breakpoint
CREATE INDEX `applications_group_idx` ON `applications` (`group_id`,`status`);--> statement-breakpoint
CREATE INDEX `applications_person_idx` ON `applications` (`person_id`);--> statement-breakpoint
CREATE INDEX `applications_phone_idx` ON `applications` (`contact_phone`);--> statement-breakpoint
CREATE TABLE `attendance` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`group_id` integer NOT NULL,
	`lesson_date` text NOT NULL,
	`person_id` integer NOT NULL,
	`status` text NOT NULL,
	`taken_by` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`group_id`) REFERENCES `groups`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`person_id`) REFERENCES `persons`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `attendance_uq` ON `attendance` (`group_id`,`lesson_date`,`person_id`);--> statement-breakpoint
CREATE TABLE `audit_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` integer,
	`action` text NOT NULL,
	`entity` text NOT NULL,
	`entity_id` text,
	`old_value` text,
	`new_value` text,
	`ip` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `audit_entity_idx` ON `audit_log` (`entity`,`entity_id`);--> statement-breakpoint
CREATE TABLE `categories` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`slug` text NOT NULL,
	`name_tr` text NOT NULL,
	`name_kmr` text,
	`name_zza` text,
	`icon` text DEFAULT 'sparkles' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `categories_slug_unique` ON `categories` (`slug`);--> statement-breakpoint
CREATE TABLE `centers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`directorate_id` integer,
	`address` text,
	`neighborhood` text,
	`lat` real,
	`lng` real,
	`phone` text,
	`open_hours` text,
	`accessibility_note` text,
	`services` text DEFAULT '[]',
	`note` text,
	`active` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`directorate_id`) REFERENCES `directorates`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `centers_code_unique` ON `centers` (`code`);--> statement-breakpoint
CREATE TABLE `certificates` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`enrollment_id` integer NOT NULL,
	`person_id` integer NOT NULL,
	`course_id` integer NOT NULL,
	`type` text NOT NULL,
	`number` text NOT NULL,
	`verify_code` text NOT NULL,
	`issued_by` integer,
	`issued_at` integer NOT NULL,
	FOREIGN KEY (`enrollment_id`) REFERENCES `enrollments`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`person_id`) REFERENCES `persons`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `certificates_enrollment_id_unique` ON `certificates` (`enrollment_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `certificates_number_unique` ON `certificates` (`number`);--> statement-breakpoint
CREATE UNIQUE INDEX `certificates_verify_code_unique` ON `certificates` (`verify_code`);--> statement-breakpoint
CREATE TABLE `consents` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`person_id` integer NOT NULL,
	`application_id` integer,
	`privacy_ack` integer NOT NULL,
	`photo_video` integer NOT NULL,
	`sms_announcements` integer NOT NULL,
	`channel` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`person_id`) REFERENCES `persons`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `courses` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`directorate_id` integer NOT NULL,
	`category_id` integer NOT NULL,
	`name_tr` text NOT NULL,
	`name_kmr` text,
	`name_zza` text,
	`desc_tr` text,
	`desc_kmr` text,
	`desc_zza` text,
	`requirements_tr` text,
	`requirements_kmr` text,
	`requirements_zza` text,
	`certificate_type` text DEFAULT 'Katılım belgesi',
	`age_min` integer,
	`age_max` integer,
	`gender` text DEFAULT 'mixed' NOT NULL,
	`education_req` text,
	`health_declaration` integer DEFAULT false NOT NULL,
	`absence_limit` integer DEFAULT 4 NOT NULL,
	`published` integer DEFAULT true NOT NULL,
	`note` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`directorate_id`) REFERENCES `directorates`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `courses_dir_idx` ON `courses` (`directorate_id`);--> statement-breakpoint
CREATE TABLE `directorates` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`code` text NOT NULL,
	`name_tr` text NOT NULL,
	`name_kmr` text,
	`name_zza` text,
	`short_tr` text,
	`short_kmr` text,
	`short_zza` text,
	`about_tr` text,
	`about_kmr` text,
	`about_zza` text,
	`services` text DEFAULT '[]',
	`phone` text,
	`color` text,
	`responsible_user_id` integer,
	`active` integer DEFAULT true NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `directorates_code_unique` ON `directorates` (`code`);--> statement-breakpoint
CREATE TABLE `enrollments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`application_id` integer NOT NULL,
	`enrolled_at` integer NOT NULL,
	`approved_by` integer,
	`status` text DEFAULT 'active' NOT NULL,
	`exit_reason` text,
	`absence_warned_at` integer,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `enrollments_application_id_unique` ON `enrollments` (`application_id`);--> statement-breakpoint
CREATE TABLE `group_instructors` (
	`group_id` integer NOT NULL,
	`instructor_id` integer NOT NULL,
	PRIMARY KEY(`group_id`, `instructor_id`),
	FOREIGN KEY (`group_id`) REFERENCES `groups`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`instructor_id`) REFERENCES `instructors`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `groups` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`course_id` integer NOT NULL,
	`term_id` integer NOT NULL,
	`center_id` integer,
	`label` text,
	`days` text DEFAULT '[]' NOT NULL,
	`days_note` text,
	`start_time` text,
	`end_time` text,
	`age_min` integer,
	`age_max` integer,
	`gender` text,
	`capacity` integer,
	`waitlist_limit` integer DEFAULT 10 NOT NULL,
	`placement_method` text DEFAULT 'queue' NOT NULL,
	`confirm_hours` integer DEFAULT 48 NOT NULL,
	`published` integer DEFAULT true NOT NULL,
	`lottery_drawn_at` integer,
	`lottery_drawn_by` integer,
	`lottery_seed` text,
	`note` text,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`term_id`) REFERENCES `terms`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`center_id`) REFERENCES `centers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `groups_course_idx` ON `groups` (`course_id`);--> statement-breakpoint
CREATE INDEX `groups_term_idx` ON `groups` (`term_id`);--> statement-breakpoint
CREATE TABLE `guardianships` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`guardian_id` integer NOT NULL,
	`child_id` integer NOT NULL,
	`relation` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`guardian_id`) REFERENCES `persons`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`child_id`) REFERENCES `persons`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `guardianship_uq` ON `guardianships` (`guardian_id`,`child_id`);--> statement-breakpoint
CREATE TABLE `instructors` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`full_name` text NOT NULL,
	`branches` text,
	`directorate_id` integer NOT NULL,
	`phone` text,
	`show_on_site` integer DEFAULT true NOT NULL,
	`photo_consent` integer DEFAULT false NOT NULL,
	`photo_url` text,
	FOREIGN KEY (`directorate_id`) REFERENCES `directorates`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `otp_codes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`phone` text NOT NULL,
	`purpose` text NOT NULL,
	`code_hash` text NOT NULL,
	`expires_at` integer NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`consumed_at` integer,
	`ip` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `otp_phone_idx` ON `otp_codes` (`phone`,`purpose`);--> statement-breakpoint
CREATE TABLE `persons` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`tckn` text,
	`foreign_id_no` text,
	`first_name` text NOT NULL,
	`last_name` text NOT NULL,
	`birth_date` text,
	`gender` text,
	`phone` text,
	`phone_verified_at` integer,
	`email` text,
	`neighborhood` text,
	`address` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `persons_tckn_unique` ON `persons` (`tckn`);--> statement-breakpoint
CREATE INDEX `persons_phone_idx` ON `persons` (`phone`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`user_id` integer,
	`phone` text,
	`expires_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sms_batches` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`directorate_id` integer,
	`created_by` integer,
	`approved_by` integer,
	`template_key` text,
	`target_desc` text NOT NULL,
	`body` text NOT NULL,
	`recipient_count` integer NOT NULL,
	`status` text NOT NULL,
	`scheduled_at` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`directorate_id`) REFERENCES `directorates`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `sms_messages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`batch_id` integer,
	`kind` text NOT NULL,
	`template_key` text,
	`directorate_id` integer,
	`person_id` integer,
	`application_id` integer,
	`phone` text NOT NULL,
	`body` text NOT NULL,
	`chars` integer NOT NULL,
	`segments` integer NOT NULL,
	`sender_user_id` integer,
	`status` text DEFAULT 'queued' NOT NULL,
	`provider_ref` text,
	`error` text,
	`scheduled_at` integer,
	`sent_at` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`batch_id`) REFERENCES `sms_batches`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `sms_person_idx` ON `sms_messages` (`person_id`);--> statement-breakpoint
CREATE INDEX `sms_phone_idx` ON `sms_messages` (`phone`);--> statement-breakpoint
CREATE TABLE `sms_templates` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`key` text NOT NULL,
	`directorate_id` integer,
	`name` text NOT NULL,
	`body` text NOT NULL,
	FOREIGN KEY (`directorate_id`) REFERENCES `directorates`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sms_template_uq` ON `sms_templates` (`key`,`directorate_id`);--> statement-breakpoint
CREATE TABLE `terms` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`apply_opens_at` integer NOT NULL,
	`apply_closes_at` integer NOT NULL,
	`classes_start` text NOT NULL,
	`classes_end` text NOT NULL,
	`max_courses_per_person` integer DEFAULT 2 NOT NULL,
	`active` integer DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`username` text NOT NULL,
	`full_name` text NOT NULL,
	`role` text NOT NULL,
	`directorate_id` integer,
	`instructor_id` integer,
	`phone` text,
	`password_hash` text NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`last_login_at` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`directorate_id`) REFERENCES `directorates`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`instructor_id`) REFERENCES `instructors`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_username_unique` ON `users` (`username`);