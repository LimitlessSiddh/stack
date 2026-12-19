CREATE TABLE `meals` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`at` integer NOT NULL,
	`name` text NOT NULL,
	`kcal` integer NOT NULL,
	`protein` integer DEFAULT 0 NOT NULL,
	`carbs` integer DEFAULT 0 NOT NULL,
	`fat` integer DEFAULT 0 NOT NULL,
	`estimate` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `meals_date` ON `meals` (`date`);--> statement-breakpoint
CREATE TABLE `water` (
	`date` text PRIMARY KEY NOT NULL,
	`ml` integer NOT NULL,
	`updated_at` text NOT NULL
);
