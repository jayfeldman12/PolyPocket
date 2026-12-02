-- Diet simplification: three levels (intolerance / dislike / like), foods and drinks combined.
-- Mirrored for backups by upgradeLegacyDietItem() in src/lib/diet.ts.
UPDATE `diet_item` SET `level` = 'intolerance' WHERE `level` IN ('allergy', 'sick');--> statement-breakpoint
UPDATE `diet_item` SET `level` = 'dislike' WHERE `level` = 'wont_eat';--> statement-breakpoint
UPDATE `diet_item` SET `level` = 'like' WHERE `level` = 'love';--> statement-breakpoint
UPDATE `diet_item` SET `category` = 'food' WHERE `category` = 'drink';--> statement-breakpoint
-- Cuisines only have likes and dislikes.
UPDATE `diet_item` SET `level` = 'dislike' WHERE `category` = 'cuisine' AND `level` = 'intolerance';
