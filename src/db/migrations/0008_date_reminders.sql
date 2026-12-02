ALTER TABLE `field` ADD `remind_days_before` integer;--> statement-breakpoint
-- Birthdays and anniversaries get a reminder on the day; other dates start without one.
UPDATE `field` SET `remind_days_before` = 0 WHERE `type` = 'date' AND (`builtin_key` = 'birthday' OR lower(`label`) LIKE '%anniversar%');
