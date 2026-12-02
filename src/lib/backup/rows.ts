/** Validation schemas for data.json, derived from the Drizzle schema so they can't drift. */
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';

import * as schema from '@/db/schema';

export const backupDataSchema = z.object({
  profile: z.array(createSelectSchema(schema.profile)),
  label: z.array(createSelectSchema(schema.label)),
  profileLabel: z.array(createSelectSchema(schema.profileLabel)),
  field: z.array(createSelectSchema(schema.field)),
  dietItem: z.array(createSelectSchema(schema.dietItem)),
  orderPreference: z.array(createSelectSchema(schema.orderPreference)),
  note: z.array(createSelectSchema(schema.note)),
  photo: z.array(createSelectSchema(schema.photo)),
  connection: z.array(createSelectSchema(schema.connection)),
  calendarLink: z.array(createSelectSchema(schema.calendarLink)),
  setting: z.array(createSelectSchema(schema.setting)),
});

export type BackupData = z.infer<typeof backupDataSchema>;

export const BACKUP_TABLE_KEYS = Object.keys(backupDataSchema.shape) as (keyof BackupData)[];
