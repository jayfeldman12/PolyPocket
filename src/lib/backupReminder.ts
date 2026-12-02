/** When to show the home-screen backup reminder (docs/SPEC.md §5.1). Pure. */
export const REMIND_AFTER_DAYS = 30;
export const SNOOZE_DAYS = 7;
const DAY = 86_400_000;

export interface ReminderState {
  enabled: boolean;
  lastBackupAt: string | null;
  lastDataChangeAt: string | null;
  snoozedUntil: string | null;
  hasAnyPeople: boolean;
}

export function shouldShowBackupReminder(s: ReminderState, now = new Date()): boolean {
  if (!s.enabled || !s.hasAnyPeople) return false;
  if (s.snoozedUntil && new Date(s.snoozedUntil).getTime() > now.getTime()) return false;
  if (!s.lastBackupAt) return true;
  const last = new Date(s.lastBackupAt).getTime();
  const changedSince = s.lastDataChangeAt != null && new Date(s.lastDataChangeAt).getTime() > last;
  return changedSince && now.getTime() - last > REMIND_AFTER_DAYS * DAY;
}

export function snoozeUntil(now = new Date()): string {
  return new Date(now.getTime() + SNOOZE_DAYS * DAY).toISOString();
}
