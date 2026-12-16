CREATE TABLE `idea_nudges` (
	`week` text PRIMARY KEY NOT NULL,
	`picks` text NOT NULL,
	`idx` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`source` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
