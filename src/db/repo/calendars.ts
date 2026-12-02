/**
 * Which phone calendars belong to whom (docs/SPEC.md §8.4), and everyone's dates for the
 * calendar views. Events themselves are read live from the phone (src/lib/deviceCalendar.ts).
 */
import { and, asc, eq, inArray, ne, notInArray } from 'drizzle-orm';

import type { LinkInfo, PersonDate } from '@/lib/calendar';
import { type DateValue, parseFieldValue } from '@/lib/fields';

import { getDb } from '../client';
import { notifyDataChanged } from '../live';
import { calendarLink, field, profile } from '../schema';
import { newId, nowIso } from '../util';

type Tx = Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0];

export interface CalendarDraft {
  calendarId: string;
  title: string;
  account: string;
}

export function listCalendarLinks(profileId?: string): LinkInfo[] {
  return getDb()
    .select({
      id: calendarLink.id,
      profileId: calendarLink.profileId,
      calendarId: calendarLink.calendarId,
      title: calendarLink.title,
      account: calendarLink.account,
    })
    .from(calendarLink)
    .where(profileId ? eq(calendarLink.profileId, profileId) : undefined)
    .orderBy(asc(calendarLink.position), asc(calendarLink.createdAt))
    .all();
}

export function hasCalendarLinks(profileId?: string): boolean {
  return (
    getDb()
      .select({ id: calendarLink.id })
      .from(calendarLink)
      .where(profileId ? eq(calendarLink.profileId, profileId) : undefined)
      .limit(1)
      .get() !== undefined
  );
}

/** Calendar id → name of whoever it's connected to, for the calendar picker. */
export function calendarOwners(): Map<string, { profileId: string; name: string; isSelf: boolean }> {
  const rows = getDb()
    .select({ calendarId: calendarLink.calendarId, profileId: profile.id, name: profile.name, kind: profile.kind })
    .from(calendarLink)
    .innerJoin(profile, eq(profile.id, calendarLink.profileId))
    .all();
  return new Map(rows.map((r) => [r.calendarId, { profileId: r.profileId, name: r.name, isSelf: r.kind === 'self' }]));
}

/**
 * Replaces a profile's calendars (from the Info editor). A calendar can belong to one person,
 * so choosing one that was someone else's moves it here.
 */
export function setProfileCalendars(tx: Tx, profileId: string, drafts: readonly CalendarDraft[]) {
  const ids = drafts.map((d) => d.calendarId);
  tx.delete(calendarLink)
    .where(and(eq(calendarLink.profileId, profileId), ids.length ? notInArray(calendarLink.calendarId, ids) : undefined))
    .run();
  if (ids.length === 0) return;
  tx.delete(calendarLink)
    .where(and(ne(calendarLink.profileId, profileId), inArray(calendarLink.calendarId, ids)))
    .run();
  const now = nowIso();
  drafts.forEach((d, position) => {
    tx.insert(calendarLink)
      .values({ id: newId(), profileId, calendarId: d.calendarId, title: d.title, account: d.account, position })
      .onConflictDoUpdate({
        target: calendarLink.calendarId,
        set: { title: d.title, account: d.account, position, updatedAt: now },
      })
      .run();
  });
}

/** Records where linked calendars were found on this phone (see matchLinks). */
export function updateCalendarLinks(updates: readonly { linkId: string; calendarId: string; title: string; account: string }[]) {
  if (updates.length === 0) return;
  const db = getDb();
  const now = nowIso();
  db.transaction((tx) => {
    for (const u of updates) {
      tx.update(calendarLink)
        .set({ calendarId: u.calendarId, title: u.title, account: u.account, updatedAt: now })
        .where(eq(calendarLink.id, u.linkId))
        .run();
    }
  });
  // Bookkeeping, not an edit by the user: refresh views without prompting a backup.
  notifyDataChanged('settings');
}

/** Birthdays and other date fields of people (and you), for the calendar views. */
export function listPersonDates(profileIds?: readonly string[]): PersonDate[] {
  if (profileIds && profileIds.length === 0) return [];
  const rows = getDb()
    .select({ f: field, name: profile.name, kind: profile.kind })
    .from(field)
    .innerJoin(profile, eq(profile.id, field.profileId))
    .where(
      and(
        eq(field.type, 'date'),
        inArray(profile.kind, ['person', 'self']),
        profileIds ? inArray(field.profileId, [...profileIds]) : undefined,
      ),
    )
    .orderBy(asc(field.position))
    .all();
  const out: PersonDate[] = [];
  for (const { f, name, kind } of rows) {
    const value = parseFieldValue('date', f.value) as DateValue | null;
    if (!value) continue;
    out.push({
      profileId: f.profileId,
      name,
      isSelf: kind === 'self',
      label: f.builtinKey === 'birthday' ? 'Birthday' : f.label,
      isBirthday: f.builtinKey === 'birthday',
      value,
      remind: f.remindDaysBefore,
    });
  }
  return out;
}
