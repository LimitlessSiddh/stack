CREATE TABLE `focus_activities` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`min_minutes` integer NOT NULL,
	`archived` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `focus_sessions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`activity` text NOT NULL,
	`minutes` integer NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `focus_sessions_date` ON `focus_sessions` (`date`);