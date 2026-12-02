ALTER TABLE `label` ADD `sort_order` real DEFAULT 0 NOT NULL;--> statement-breakpoint
-- Existing labels keep the order they were created in.
UPDATE `label` SET `sort_order` = (
  SELECT COUNT(*) FROM `label` AS `l2`
  WHERE `l2`.`created_at` < `label`.`created_at`
    OR (`l2`.`created_at` = `label`.`created_at` AND `l2`.`id` < `label`.`id`)
);
