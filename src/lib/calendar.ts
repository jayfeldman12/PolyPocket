/**
 * Calendar views (docs/SPEC.md §8.4): events from calendars on this phone plus everyone's
 * birthdays and other dates, merged per person. Pure (no React, no native module), so it's
 * unit tested; reading the phone's calendars is src/lib/deviceCalendar.ts.
 */
import { type DateValue, daysInMonth } from './fields';

export interface CalEvent {
  /** Unique per occurrence (recurring events share an id). */
  key: string;
  profileId: string;
  title: string;
  /** Epoch ms. All-day events run from local midnight to the midnight after their last day. */
  start: number;
  end: number;
  allDay: boolean;
  /** Counts as busy for "Free together". */
  busy: boolean;
  /** #RRGGBB of the calendar it came from. */
  color: string | null;
  location: string | null;
  notes: string | null;
  calendarTitle: string | null;
  source: { kind: 'device'; eventId: string } | { kind: 'date'; emoji: string; isBirthday: boolean };
}

export interface Interval {
  start: number;
  end: number;
}

// ---------------------------------------------------------------------------
// Days (local time). Days are Dates at local midnight; adding days uses setDate so DST works.

export function startOfDay(d: Date | number): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function addDays(d: Date | number, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

/** The Sunday on or before `d`. */
export function startOfWeek(d: Date | number): Date {
  const x = startOfDay(d);
  return addDays(x, -x.getDay());
}

export function sameDay(a: Date | number, b: Date | number): boolean {
  return startOfDay(a).getTime() === startOfDay(b).getTime();
}

/** Days from `from` (inclusive) to `to` (exclusive). */
export function daysBetween(from: Date, to: Date): Date[] {
  const out: Date[] = [];
  for (let d = startOfDay(from); d < to; d = addDays(d, 1)) out.push(d);
  return out;
}

/** Whether an event touches the day starting at `day`. */
export function occursOn(e: Interval, day: Date): boolean {
  const s = day.getTime();
  const end = addDays(day, 1).getTime();
  return e.start < end && e.end > s;
}

// ---------------------------------------------------------------------------
// Birthdays, anniversaries and other dates from people's Info

export interface PersonDate {
  profileId: string;
  /** "You" for yourself. */
  name: string;
  isSelf: boolean;
  /** Field label, e.g. "Anniversary"; "Birthday" for the built-in one. */
  label: string;
  isBirthday: boolean;
  value: DateValue;
  /** Days before to remind (0 = on the day), or null for none. */
  remind?: number | null;
}

/** "Sam’s birthday", "Your birthday", "Sam · Anniversary (5 years)". */
export function dateTitle(d: PersonDate, year: number): string {
  if (d.isBirthday) return d.isSelf ? 'Your birthday' : `${d.name}’s birthday`;
  // Ages are left off birthdays (many people don't want them spelled out), but years
  // together, sober, etc. are the point of the date.
  const years = d.value.year !== undefined ? year - d.value.year : 0;
  const label = d.label.trim() || 'Date';
  return `${d.isSelf ? 'You' : d.name} · ${label}${years > 0 ? ` (${years} ${years === 1 ? 'year' : 'years'})` : ''}`;
}

export const dateEmoji = (d: Pick<PersonDate, 'isBirthday' | 'label'>) =>
  d.isBirthday ? '🎂' : /anniversar/i.test(d.label) ? '💞' : '🗓️';

/** The date `d` falls on in `year` (Feb 29 falls on Feb 28 in other years). */
export function dateInYear(d: Pick<PersonDate, 'value'>, year: number): Date {
  return new Date(year, d.value.month - 1, Math.min(d.value.day, daysInMonth(d.value.month, year)));
}

/** Each date's yearly occurrences in [from, to). Feb 29 falls on Feb 28 in other years. */
export function annualOccurrences(dates: readonly PersonDate[], from: Date, to: Date): CalEvent[] {
  const out: CalEvent[] = [];
  for (const d of dates) {
    for (let year = from.getFullYear(); year <= to.getFullYear(); year++) {
      if (d.value.year !== undefined && year < d.value.year) continue;
      const start = dateInYear(d, year);
      if (start < startOfDay(from) || start >= to) continue;
      out.push({
        key: `date:${d.profileId}:${d.label}:${year}`,
        profileId: d.profileId,
        title: dateTitle(d, year),
        start: start.getTime(),
        end: addDays(start, 1).getTime(),
        allDay: true,
        busy: false,
        color: null,
        location: null,
        notes: null,
        calendarTitle: null,
        source: { kind: 'date', emoji: dateEmoji(d), isBirthday: d.isBirthday },
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Events from the phone

export type Availability = 'busy' | 'free' | 'tentative' | 'unavailable' | 'notSupported' | string;

/**
 * Whether an event blocks time for "Free together". Timed events do unless marked free;
 * all-day events (holidays, trips, "WFH") only when explicitly marked busy, which matches how
 * Google and Apple calendars treat them by default.
 */
export function isBusy(allDay: boolean, availability: Availability | undefined): boolean {
  if (allDay) return availability === 'busy' || availability === 'unavailable';
  return availability !== 'free';
}

/**
 * The local days an all-day event covers, as [local midnight, local midnight). Android stores
 * all-day events at UTC midnight, so they'd land on the previous day west of Greenwich;
 * `utc` reads the date in UTC instead.
 */
export function allDayRange(start: Date, end: Date, utc: boolean): Interval {
  const day = (d: Date) =>
    utc ? new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) : startOfDay(d);
  const s = day(start);
  let e = day(end);
  if (e <= s) e = addDays(s, 1);
  return { start: s.getTime(), end: e.getTime() };
}

/** Sorts for lists: all-day first, then by start, then longest first, then title. */
export function compareEvents(a: CalEvent, b: CalEvent): number {
  return (
    Number(b.allDay) - Number(a.allDay) ||
    a.start - b.start ||
    b.end - a.end ||
    a.title.localeCompare(b.title)
  );
}

/** Agenda: days that have something, each with its events in order. Multi-day events repeat. */
export function agendaDays(events: readonly CalEvent[], from: Date, to: Date): { day: Date; events: CalEvent[] }[] {
  const sorted = [...events].sort(compareEvents);
  return daysBetween(from, to)
    .map((day) => ({ day, events: sorted.filter((e) => occursOn(e, day)) }))
    .filter((d) => d.events.length > 0);
}

// ---------------------------------------------------------------------------
// Free together

/** Overlapping or touching intervals merged, sorted. */
export function mergeIntervals(intervals: readonly Interval[]): Interval[] {
  const sorted = [...intervals].filter((i) => i.end > i.start).sort((a, b) => a.start - b.start);
  const out: Interval[] = [];
  for (const i of sorted) {
    const last = out[out.length - 1];
    if (last && i.start <= last.end) last.end = Math.max(last.end, i.end);
    else out.push({ ...i });
  }
  return out;
}

/**
 * Every stretch of `day` (midnight to midnight) when none of the events is busy, however short.
 * Pass the events of everyone being compared.
 */
export function freeTimes(events: readonly CalEvent[], day: Date): Interval[] {
  const from = startOfDay(day);
  const to = addDays(from, 1);
  const busy = mergeIntervals(
    events
      .filter((e) => e.busy && e.start < to.getTime() && e.end > from.getTime())
      .map((e) => ({ start: Math.max(e.start, from.getTime()), end: Math.min(e.end, to.getTime()) })),
  );
  const free: Interval[] = [];
  let cursor = from.getTime();
  for (const b of busy) {
    if (b.start > cursor) free.push({ start: cursor, end: b.start });
    cursor = Math.max(cursor, b.end);
  }
  if (cursor < to.getTime()) free.push({ start: cursor, end: to.getTime() });
  return free;
}

// ---------------------------------------------------------------------------
// Day view layout

/**
 * Side-by-side placement for overlapping timed events in one column: each event gets a
 * column index and the number of columns in its overlapping group.
 */
export function layoutOverlaps<T extends Interval>(events: readonly T[]): { event: T; col: number; cols: number }[] {
  const sorted = [...events].sort((a, b) => a.start - b.start || b.end - a.end);
  const out: { event: T; col: number; cols: number }[] = [];
  let group: { event: T; col: number; cols: number }[] = [];
  let groupEnd = -Infinity;
  const flush = () => {
    const cols = Math.max(1, ...group.map((g) => g.col + 1));
    for (const g of group) g.cols = cols;
    out.push(...group);
    group = [];
  };
  for (const e of sorted) {
    if (e.start >= groupEnd) {
      flush();
      groupEnd = -Infinity;
    }
    // First column whose last event has ended.
    const used = new Set(group.filter((g) => g.event.end > e.start).map((g) => g.col));
    let col = 0;
    while (used.has(col)) col++;
    group.push({ event: e, col, cols: 1 });
    groupEnd = Math.max(groupEnd, e.end);
  }
  flush();
  return out;
}

/** Minutes since the start of `day`, clamped to the day. */
export function minutesInto(day: Date, t: number): number {
  return Math.min(24 * 60, Math.max(0, (t - day.getTime()) / 60_000));
}

// ---------------------------------------------------------------------------
// Formatting

export function formatTime(t: number | Date): string {
  const d = new Date(t);
  return d.toLocaleTimeString([], d.getMinutes() ? { hour: 'numeric', minute: '2-digit' } : { hour: 'numeric' });
}

/** "3 – 4:30 PM"-style range, or "All day". Multi-day events show their dates. */
export function formatEventTime(e: CalEvent): string {
  if (e.allDay) {
    const lastDay = addDays(e.end, -1);
    return sameDay(e.start, lastDay) ? 'All day' : `${formatShortDate(e.start)} – ${formatShortDate(lastDay)}`;
  }
  if (!sameDay(e.start, e.end - 1)) return `${formatShortDate(e.start)} ${formatTime(e.start)} – ${formatShortDate(e.end)} ${formatTime(e.end)}`;
  return `${formatTime(e.start)} – ${formatTime(e.end)}`;
}

/** "Dec 3". */
export function formatShortDate(t: number | Date): string {
  return new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' });
}

/** "Today", "Tomorrow", or "Wednesday, Dec 3". */
export function formatDayHeading(day: Date, today = new Date()): string {
  if (sameDay(day, today)) return 'Today';
  if (sameDay(day, addDays(today, 1))) return 'Tomorrow';
  return day.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
}

// ---------------------------------------------------------------------------
// Matching saved links to this phone's calendars

export interface DeviceCalendarInfo {
  id: string;
  title: string;
  account: string;
  color: string | null;
  /**
   * Whether its events are on this phone where other apps can read them. On Android that takes
   * two per-calendar flags, "sync events" and "visible"; Google leaves both off for many shared
   * and subscribed calendars. Always true on iOS.
   */
  synced: boolean;
}

export interface LinkInfo {
  id: string;
  profileId: string;
  calendarId: string;
  title: string;
  account: string;
}

/**
 * Finds each link's calendar on this phone. Ids alone can't be trusted: they differ between
 * phones (a restored backup) and Android can reuse an id for a different calendar after one is
 * removed. So, in order:
 *  1. Same id, same title and account: that's it.
 *  2. Exactly one unclaimed calendar with the same title and account: it moved to a new id.
 *  3. Same id and account but a new title: it was renamed.
 * Anything else is missing (never a guess between several, or a calendar from another account).
 */
export function matchLinks(
  links: readonly LinkInfo[],
  calendars: readonly DeviceCalendarInfo[],
): {
  found: Map<string, DeviceCalendarInfo>;
  /** Links to update: new id, and current title/account (they can be renamed). */
  updates: { linkId: string; calendarId: string; title: string; account: string }[];
  missing: LinkInfo[];
} {
  const byId = new Map(calendars.map((c) => [c.id, c]));
  const found = new Map<string, DeviceCalendarInfo>();
  const claimed = new Set<string>();
  const exact = (l: LinkInfo) => {
    const c = byId.get(l.calendarId);
    return c && c.title === l.title && c.account === l.account ? c : undefined;
  };
  for (const l of links) {
    const c = exact(l);
    if (c) {
      found.set(l.id, c);
      claimed.add(c.id);
    }
  }
  for (const l of links) {
    if (found.has(l.id)) continue;
    const sameName = calendars.filter((c) => !claimed.has(c.id) && c.title === l.title && c.account === l.account);
    const byIdCal = byId.get(l.calendarId);
    const renamed = byIdCal && byIdCal.account === l.account && !claimed.has(byIdCal.id) ? byIdCal : undefined;
    const c = sameName.length === 1 ? sameName[0] : sameName.length === 0 ? renamed : undefined;
    if (c) {
      found.set(l.id, c);
      claimed.add(c.id);
    }
  }
  const updates: { linkId: string; calendarId: string; title: string; account: string }[] = [];
  const missing: LinkInfo[] = [];
  for (const l of links) {
    const c = found.get(l.id);
    if (!c) missing.push(l);
    else if (c.id !== l.calendarId || c.title !== l.title || c.account !== l.account) {
      updates.push({ linkId: l.id, calendarId: c.id, title: c.title, account: c.account });
    }
  }
  return { found, updates, missing };
}

/**
 * The calendar picker's groups. Accounts you've already connected a calendar from come first
 * (alphabetically), then the rest. Within an account, calendars that sync come before those
 * that don't (their events aren't on the phone), then by title.
 */
export function pickerGroups(
  calendars: readonly DeviceCalendarInfo[],
  connected: ReadonlySet<string>,
): { account: string; calendars: DeviceCalendarInfo[]; used: boolean }[] {
  const byAccount = new Map<string, DeviceCalendarInfo[]>();
  for (const c of calendars) byAccount.set(c.account, [...(byAccount.get(c.account) ?? []), c]);
  return [...byAccount.entries()]
    .map(([account, cals]) => ({
      account,
      used: cals.some((c) => connected.has(c.id)),
      calendars: [...cals].sort((a, b) => Number(b.synced) - Number(a.synced) || a.title.localeCompare(b.title)),
    }))
    .sort((a, b) => Number(b.used) - Number(a.used) || a.account.localeCompare(b.account));
}
