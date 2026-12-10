CREATE TABLE `plan_blocks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`start` integer NOT NULL,
	`end` integer NOT NULL,
	`title` text NOT NULL,
	`kind` text DEFAULT 'task' NOT NULL,
	`priority` integer,
	`done` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`date`) REFERENCES `plans`(`date`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `plan_blocks_date` ON `plan_blocks` (`date`);--> statement-breakpoint
CREATE TABLE `plans` (
	`date` text PRIMARY KEY NOT NULL,
	`dump` text DEFAULT '' NOT NULL,
	`updated_at` text NOT NULL
);
