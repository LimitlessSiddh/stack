ALTER TABLE `ideas` ADD `details` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `ideas` ADD `stage` text DEFAULT 'idea' NOT NULL;--> statement-breakpoint
ALTER TABLE `ideas` ADD `board_x` real;--> statement-breakpoint
ALTER TABLE `ideas` ADD `board_y` real;