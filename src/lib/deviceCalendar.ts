/**
 * Reads calendars synced to this phone. The OS does the syncing; PolyPocket makes no network
 * requests and never changes events. The one write is switching on sync for a calendar the
 * user picks (enableCalendarSync). See docs/SPEC.md §8.4.
 */
import * as Calendar from 'expo-calendar';
import { Linking, PermissionsAndroid, Platform } from 'react-native';

import { allDayRange, type CalEvent, type DeviceCalendarInfo, isBusy } from './calendar';

/**
 * Since 2025 the Google Calendar app on Android has its own switch for letting other apps read
 * its calendars (through the system calendar storage this module reads). When it's off, Google
 * calendars simply aren't there for us, even with Calendar permission.
 */
export const GOOGLE_SHARING_SETTING =
  'In the Google Calendar app, open Menu → Settings → General and turn on “Share Google Calendar data with other apps”.';

export type CalendarAccess = 'granted' | 'undetermined' | 'denied' | 'blocked';

function toAccess(p: { granted: boolean; canAskAgain: boolean; status: string }): CalendarAccess {
  if (p.granted) return 'granted';
  if (p.status === 'undetermined') return 'undetermined';
  return p.canAskAgain ? 'denied' : 'blocked';
}

// On Android, expo-calendar's permission functions ask for (and require) write access too.
// Reading only needs READ_CALENDAR, so ask for exactly that; write access is asked for only
// when turning on sync for a calendar (enableCalendarSync).
const READ = PermissionsAndroid.PERMISSIONS.READ_CALENDAR;
let androidBlocked = false;

export async function getCalendarAccess(): Promise<CalendarAccess> {
  if (Platform.OS === 'android') {
    if (await PermissionsAndroid.check(READ)) return 'granted';
    // Android can't tell "never asked" from "denied" without asking.
    return androidBlocked ? 'blocked' : 'undetermined';
  }
  return toAccess(await Calendar.getCalendarPermissions());
}

/** Asks for read access. When the OS won't ask again, opens the app's settings instead. */
export async function requestCalendarAccess(): Promise<CalendarAccess> {
  const current = await getCalendarAccess();
  if (current === 'granted') return current;
  if (current === 'blocked') {
    await Linking.openSettings();
    return current;
  }
  if (Platform.OS === 'android') {
    const r = await PermissionsAndroid.request(READ);
    if (r === PermissionsAndroid.RESULTS.GRANTED) return 'granted';
    androidBlocked = r === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN;
    return androidBlocked ? 'blocked' : 'denied';
  }
  return toAccess(await Calendar.requestCalendarPermissions());
}

function accountOf(c: Calendar.ExpoCalendar): string {
  return c.source?.name || c.ownerAccount || '';
}

export async function listDeviceCalendars(): Promise<DeviceCalendarInfo[]> {
  const cals = await Calendar.getCalendars(Platform.OS === 'ios' ? Calendar.EntityTypes.EVENT : undefined);
  return cals
    .map((c) => ({
      id: c.id,
      title: c.title,
      account: accountOf(c),
      color: c.color ?? null,
      // Android only returns events from calendars with both flags on.
      synced: c.isSynced !== false && c.isVisible !== false,
    }))
    .sort((a, b) => a.account.localeCompare(b.account) || a.title.localeCompare(b.title));
}

/** Events in [from, to) from these calendars, each attributed to the calendar's person. */
export async function listDeviceEvents(
  calendars: readonly { calendar: DeviceCalendarInfo; profileId: string }[],
  from: Date,
  to: Date,
): Promise<CalEvent[]> {
  if (calendars.length === 0) return [];
  const byId = new Map(calendars.map((c) => [c.calendar.id, c]));
  const events = await Calendar.listEvents(
    calendars.map((c) => c.calendar.id),
    from,
    to,
  );
  const out: CalEvent[] = [];
  for (const e of events) {
    const owner = byId.get(e.calendarId);
    if (!owner || e.status === Calendar.EventStatus.CANCELED) continue;
    const start = new Date(e.startDate);
    const end = new Date(e.endDate);
    const range = e.allDay ? allDayRange(start, end, Platform.OS === 'android') : { start: start.getTime(), end: Math.max(end.getTime(), start.getTime()) };
    out.push({
      key: `${e.calendarId}:${e.id}:${range.start}`,
      profileId: owner.profileId,
      title: e.title || '(No title)',
      ...range,
      allDay: e.allDay,
      busy: isBusy(e.allDay, e.availability),
      color: owner.calendar.color,
      location: e.location || null,
      notes: e.notes || null,
      calendarTitle: owner.calendar.title,
      source: { kind: 'device', eventId: e.id },
    });
  }
  return out;
}

/**
 * Android: switches on sync (and visibility, without which Android doesn't hand its events to
 * other apps) for one calendar, so its account downloads the events. This is the only change
 * PolyPocket ever makes to calendars, and it needs Android's calendar write permission, asked
 * for here (not at startup). Events arrive a minute or two later, once the account syncs.
 * Returns false when permission was refused.
 */
export async function enableCalendarSync(calendarId: string): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  const write = PermissionsAndroid.PERMISSIONS.WRITE_CALENDAR;
  if (!(await PermissionsAndroid.check(write))) {
    const r = await PermissionsAndroid.request(write);
    if (r !== PermissionsAndroid.RESULTS.GRANTED) {
      if (r === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) await Linking.openSettings();
      return false;
    }
  }
  const calendar = await Calendar.ExpoCalendar.get(calendarId);
  // The typings only list title and color, but Android's update takes these two flags too.
  await calendar.update({ isSynced: true, isVisible: true } as unknown as Parameters<typeof calendar.update>[0]);
  return true;
}

/** Shows the event in the phone's calendar app (view only; that app handles any editing). */
export async function openDeviceEvent(eventId: string, instanceStart: number): Promise<void> {
  const event = await Calendar.ExpoCalendarEvent.get(eventId);
  await event.openInCalendar({ instanceStartDate: new Date(instanceStart) });
}
