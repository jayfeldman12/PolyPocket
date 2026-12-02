CREATE TABLE `connection` (
	`id` text PRIMARY KEY NOT NULL,
	`a_profile_id` text NOT NULL,
	`b_profile_id` text NOT NULL,
	`mutual` integer DEFAULT true NOT NULL,
	`a_to_b_label_id` text,
	`b_to_a_label_id` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`a_profile_id`) REFERENCES `profile`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`b_profile_id`) REFERENCES `profile`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`a_to_b_label_id`) REFERENCES `label`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`b_to_a_label_id`) REFERENCES `label`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `connection_a_idx` ON `connection` (`a_profile_id`);--> statement-breakpoint
CREATE INDEX `connection_b_idx` ON `connection` (`b_profile_id`);--> statement-breakpoint
ALTER TABLE `label` ADD `is_relationship` integer DEFAULT true NOT NULL;