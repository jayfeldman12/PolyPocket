CREATE TABLE `calendar_link` (
	`id` text PRIMARY KEY NOT NULL,
	`profile_id` text NOT NULL,
	`calendar_id` text NOT NULL,
	`title` text NOT NULL,
	`account` text DEFAULT '' NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`profile_id`) REFERENCES `profile`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `calendar_link_profile_idx` ON `calendar_link` (`profile_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `calendar_link_calendar_unique` ON `calendar_link` (`calendar_id`);