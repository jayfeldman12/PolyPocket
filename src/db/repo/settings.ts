import { eq } from 'drizzle-orm';

import { getDb } from '../client';
import { notifyDataChanged } from '../live';
import { setting } from '../schema';

export interface SettingsShape {
  lastBackupAt: string | null;
  lastDataChangeAt: string | null;
  backupReminderEnabled: boolean;
  backupReminderSnoozedUntil: string | null;
  /** Shares (from QR links) already imported, newest last; see shareFingerprint. */
  importedShares: string[];
}

const DEFAULTS: SettingsShape = {
  lastBackupAt: null,
  lastDataChangeAt: null,
  backupReminderEnabled: true,
  backupReminderSnoozedUntil: null,
  importedShares: [],
};

export function getSetting<K extends keyof SettingsShape>(key: K): SettingsShape[K] {
  const row = getDb().select().from(setting).where(eq(setting.key, key)).get();
  if (!row) return DEFAULTS[key];
  try {
    return JSON.parse(row.value) as SettingsShape[K];
  } catch {
    return DEFAULTS[key];
  }
}

export function setSetting<K extends keyof SettingsShape>(
  key: K,
  value: SettingsShape[K],
  { notify = true }: { notify?: boolean } = {},
) {
  const json = JSON.stringify(value);
  getDb()
    .insert(setting)
    .values({ key, value: json })
    .onConflictDoUpdate({ target: setting.key, set: { value: json } })
    .run();
  if (notify) notifyDataChanged('settings');
}
