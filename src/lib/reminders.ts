/**
 * Date reminders (docs/SPEC.md §8.1): which local notifications to schedule for people's
 * birthdays, anniversaries and other dates. Pure, so it's tested; scheduling them with the
 * phone is src/features/reminders/scheduler.ts.
 */
import { dateEmoji, dateInYear, dateTitle, type PersonDate } from './calendar';

export interface ReminderSettings {
  enabled: boolean;
  /** Time of day reminders arrive, local time. */
  hour: number;
  minute: number;
  /** Show the person's name (and the date's label) in the notification, e.g. on the lock screen. */
  showNames: boolean;
}

export interface PlannedReminder {
  /** Stable per date and year, used as the notification's identifier. */
  key: string;
  /** Epoch ms. */
  fireAt: number;
  /** The date being reminded about (local midnight). */
  on: number;
  profileId: string;
  title: string;
  body: string;
}

/** How many to keep scheduled. iOS allows 64 pending local notifications per app. */
export const MAX_SCHEDULED = 50;

/** "Today", "Tomorrow", or "Wednesday, Dec 9". */
function when(on: Date, daysBefore: number): string {
  if (daysBefore === 0) return 'Today';
  if (daysBefore === 1) return 'Tomorrow';
  return on.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
}

/**
 * The next reminders after `now`: for each date with a reminder, its next two yearly
 * occurrences (so nothing is missed if the app isn't opened for a while), soonest first, at
 * most `limit`. With names hidden, the notification only says what kind of date it is.
 */
export function planReminders(
  dates: readonly PersonDate[],
  now: Date,
  settings: ReminderSettings,
  limit = MAX_SCHEDULED,
): PlannedReminder[] {
  if (!settings.enabled) return [];
  const out: PlannedReminder[] = [];
  for (const d of dates) {
    if (d.remind == null || d.remind < 0) continue;
    let found = 0;
    // Look a few years ahead: a week-before reminder for early January falls in December.
    for (let year = now.getFullYear(); year <= now.getFullYear() + 3 && found < 2; year++) {
      if (d.value.year !== undefined && year < d.value.year) continue;
      const on = dateInYear(d, year);
      const fire = new Date(on);
      fire.setDate(fire.getDate() - d.remind);
      fire.setHours(settings.hour, settings.minute, 0, 0);
      if (fire.getTime() <= now.getTime()) continue;
      found++;
      const emoji = dateEmoji(d);
      const title = settings.showNames
        ? `${emoji} ${dateTitle(d, year)}`
        : `${emoji} ${d.isBirthday ? 'A birthday' : 'A date to remember'}`;
      out.push({
        key: `${d.profileId}:${d.isBirthday ? 'birthday' : d.label}:${year}`,
        fireAt: fire.getTime(),
        on: on.getTime(),
        profileId: d.profileId,
        title,
        body: when(on, d.remind),
      });
    }
  }
  return out.sort((a, b) => a.fireAt - b.fireAt || a.key.localeCompare(b.key)).slice(0, limit);
}
