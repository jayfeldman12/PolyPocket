/**
 * What to do at launch given whether the DB key and DB file exist (docs/SPEC.md §3.2).
 * Pure so the decision table is unit tested.
 */
export type LaunchAction =
  /** Normal launch: open the DB with the stored key. */
  | 'open'
  /** First install: generate a key, create the DB. */
  | 'create'
  /** iOS reinstall: Keychain outlived the app. Throw the stale key away and start fresh. */
  | 'discard-key-and-create'
  /** DB without a key (e.g. restored from an OS backup). Never delete silently; ask the user. */
  | 'locked';

export function decideLaunchAction(hasKey: boolean, hasDbFile: boolean): LaunchAction {
  if (hasKey && hasDbFile) return 'open';
  if (!hasKey && !hasDbFile) return 'create';
  if (hasKey && !hasDbFile) return 'discard-key-and-create';
  return 'locked';
}

/** Migration bookkeeping row written by Drizzle's migrator. */
export interface AppliedMigration {
  created_at: number;
}

/**
 * Drizzle applies every journal entry whose `when` is newer than the latest applied
 * migration. Mirrors that logic so we can snapshot the DB before anything runs.
 */
export function hasPendingMigrations(
  journal: { entries: { when: number }[] },
  lastApplied: AppliedMigration | null,
): boolean {
  if (journal.entries.length === 0) return false;
  if (!lastApplied) return true;
  return journal.entries.some((e) => e.when > Number(lastApplied.created_at));
}
