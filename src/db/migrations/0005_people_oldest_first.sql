-- People were listed newest first; make the order oldest first (by when they were added).
UPDATE `profile` SET `sort_order` = (
  SELECT COUNT(*) FROM `profile` AS `p2`
  WHERE `p2`.`kind` = 'person'
    AND (`p2`.`created_at` < `profile`.`created_at`
      OR (`p2`.`created_at` = `profile`.`created_at` AND `p2`.`id` < `profile`.`id`))
) WHERE `kind` = 'person';
