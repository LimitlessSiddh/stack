CREATE TABLE `challenges` (
	`month` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`target` real NOT NULL,
	`exercise` text,
	`source` text NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
