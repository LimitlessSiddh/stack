CREATE TABLE `claude_threads` (
	`date` text NOT NULL,
	`id` text NOT NULL,
	`title` text NOT NULL,
	`project` text NOT NULL,
	`project_id` text NOT NULL,
	`started_at` text,
	`resolved_at` text,
	`times` text DEFAULT '[]' NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`date`, `id`)
);
--> statement-breakpoint
CREATE TABLE `thread_reads` (
	`date` text NOT NULL,
	`project_id` text NOT NULL,
	`read_at` text NOT NULL,
	PRIMARY KEY(`date`, `project_id`)
);
