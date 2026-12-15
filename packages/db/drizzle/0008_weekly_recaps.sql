CREATE TABLE `week_recaps` (
	`week` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`good` text NOT NULL,
	`bad` text NOT NULL,
	`tips` text DEFAULT '[]' NOT NULL,
	`themes` text DEFAULT '[]' NOT NULL,
	`shipped` text DEFAULT '[]' NOT NULL,
	`hash` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
