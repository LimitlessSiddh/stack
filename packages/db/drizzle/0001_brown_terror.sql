CREATE TABLE `ideas` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`text` text NOT NULL,
	`tag` text DEFAULT 'random' NOT NULL,
	`pinned` integer DEFAULT false NOT NULL,
	`used` integer DEFAULT false NOT NULL,
	`used_at` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `ideas_date` ON `ideas` (`date`);