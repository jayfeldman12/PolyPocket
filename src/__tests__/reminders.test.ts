import type { PersonDate } from '@/lib/calendar';
import { planReminders, type ReminderSettings } from '@/lib/reminders';

const settings: ReminderSettings = { enabled: true, hour: 9, minute: 0, showNames: true };
const date = (extra: Partial<PersonDate>): PersonDate => ({
  profileId: 'sam',
  name: 'Sam',
  isSelf: false,
  label: 'Birthday',
  isBirthday: true,
  value: { month: 12, day: 3, year: 1990 },
  remind: 0,
  ...extra,
});
const local = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
};

describe('date reminders', () => {
  const now = new Date(2026, 11, 2, 12, 0); // Dec 2, noon

  it('schedules the next two occurrences at the chosen time, soonest first', () => {
    const plan = planReminders([date({})], now, settings);
    expect(plan.map((p) => [local(p.fireAt), p.title, p.body])).toEqual([
      ['2026-12-3 9:00', '🎂 Sam’s birthday', 'Today'],
      ['2027-12-3 9:00', '🎂 Sam’s birthday', 'Today'],
    ]);
  });

  it('reminds days before, and skips a time that has already passed today', () => {
    // Dec 3 minus a day is today (Dec 2) at 9 AM, already past at noon, so next year's.
    const tomorrow = planReminders([date({ remind: 1 })], now, settings);
    expect(local(tomorrow[0].fireAt)).toBe('2027-12-2 9:00');
    expect(tomorrow[0].body).toBe('Tomorrow');
    const week = planReminders([date({ value: { month: 1, day: 5 }, remind: 7 })], now, settings);
    expect(local(week[0].fireAt)).toBe('2026-12-29 9:00');
    expect(week[0].body).toMatch(/Jan 5/);
  });

  it('leaves out dates without a reminder, and everything when turned off', () => {
    expect(planReminders([date({ remind: null })], now, settings)).toEqual([]);
    expect(planReminders([date({})], now, { ...settings, enabled: false })).toEqual([]);
  });

  it('hides names and labels when asked', () => {
    const plan = planReminders(
      [date({}), date({ label: 'Sobriety date', isBirthday: false, value: { month: 12, day: 10, year: 2020 } })],
      now,
      { ...settings, showNames: false },
    );
    expect(plan.slice(0, 2).map((p) => p.title)).toEqual(['🎂 A birthday', '🗓️ A date to remember']);
    expect(plan.every((p) => !p.title.includes('Sam') && !p.title.includes('Sobriety'))).toBe(true);
  });

  it('counts years for anniversaries and starts from the first one', () => {
    const anniv = date({ label: 'Anniversary', isBirthday: false, value: { month: 12, day: 20, year: 2026 } });
    const plan = planReminders([anniv], now, settings);
    expect(plan.map((p) => p.title)).toEqual(['💞 Sam · Anniversary', '💞 Sam · Anniversary (1 year)']);
  });

  it('keeps at most the limit', () => {
    const many = Array.from({ length: 40 }, (_, i) => date({ profileId: `p${i}`, value: { month: (i % 12) + 1, day: 1 } }));
    expect(planReminders(many, now, settings, 50)).toHaveLength(50);
  });
});
