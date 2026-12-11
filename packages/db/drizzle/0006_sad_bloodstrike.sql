CREATE TABLE `journey_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`week` text NOT NULL,
	`text` text NOT NULL,
	`position` integer NOT NULL,
	`done` integer DEFAULT false NOT NULL,
	`done_at` text,
	FOREIGN KEY (`week`) REFERENCES `journey_weeks`(`week`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `journey_items_week` ON `journey_items` (`week`);--> statement-breakpoint
CREATE TABLE `journey_weeks` (
	`week` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`summary` text DEFAULT '' NOT NULL,
	`raw` text NOT NULL,
	`themes` text DEFAULT '[]' NOT NULL,
	`shipped` text DEFAULT '[]' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
