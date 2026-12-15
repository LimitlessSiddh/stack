-- Weeks now run Monday to Sunday. Move each report keyed by a Sunday to the Monday after it
-- (the old Sunday-to-Saturday week shares six days with that Monday week). Parent first, then items,
-- then drop the old row, so the foreign key holds at every step.
INSERT INTO `journey_weeks` (`week`, `title`, `summary`, `raw`, `themes`, `shipped`, `created_at`, `updated_at`)
SELECT date(`week`, '+1 day'), `title`, `summary`, `raw`, `themes`, `shipped`, `created_at`, `updated_at`
FROM `journey_weeks` WHERE strftime('%w', `week`) = '0';
--> statement-breakpoint
UPDATE `journey_items` SET `week` = date(`week`, '+1 day') WHERE strftime('%w', `week`) = '0';
--> statement-breakpoint
DELETE FROM `journey_weeks` WHERE strftime('%w', `week`) = '0';
