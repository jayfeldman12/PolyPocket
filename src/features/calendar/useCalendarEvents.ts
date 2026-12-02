/**
 * Live calendar data for a set of people: events from their phone calendars (read when the
 * screen is shown, when the app comes back to the foreground, and on refresh) plus their
 * birthdays and other dates. Nothing here is stored.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { useDbQuery } from '@/db/live';
import { listCalendarLinks, listPersonDates, updateCalendarLinks } from '@/db/repo/calendars';
import { annualOccurrences, type CalEvent, type DeviceCalendarInfo, type LinkInfo, matchLinks } from '@/lib/calendar';
import {
  type CalendarAccess,
  getCalendarAccess,
  listDeviceCalendars,
  listDeviceEvents,
  requestCalendarAccess,
} from '@/lib/deviceCalendar';

export interface CalendarData {
  /** Device events and dates, unsorted. */
  events: CalEvent[];
  /** Still reading from the phone (dates are already in `events`). */
  loading: boolean;
  /**
   * Nothing read yet for these people and dates (so phone events are still to come). False
   * during background refreshes, which keep showing what was there.
   */
  waiting: boolean;
  access: CalendarAccess | null;
  /** People (of those asked for) with at least one calendar connected, in the order given. */
  withCalendars: string[];
  /** Connected calendars that aren't on this phone. */
  missing: LinkInfo[];
  /** Connected calendars that are on this phone but don't sync, so have no events here. */
  unsynced: DeviceCalendarInfo[];
  /** Linked calendars found on this phone, by link id. */
  found: Map<string, DeviceCalendarInfo>;
  error: string | null;
  refresh: () => void;
  requestAccess: () => void;
}

export function useCalendarEvents(profileIds: readonly string[], from: Date, to: Date): CalendarData {
  const idsKey = profileIds.join(',');
  const allLinks = useDbQuery(() => listCalendarLinks());
  const dates = useDbQuery(() => listPersonDates(profileIds), idsKey);
  const [tick, setTick] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    events: CalEvent[];
    access: CalendarAccess | null;
    missing: LinkInfo[];
    unsynced: DeviceCalendarInfo[];
    found: Map<string, DeviceCalendarInfo>;
    error: string | null;
  } | null>(null);

  const ids = new Set(profileIds);
  const links = allLinks.filter((l) => ids.has(l.profileId));
  const withCalendars = profileIds.filter((id) => links.some((l) => l.profileId === id));
  const linksKey = allLinks.map((l) => `${l.id}:${l.calendarId}:${l.profileId}`).join('|');
  const loadKey = `${idsKey}#${linksKey}#${from.getTime()}#${to.getTime()}#${tick}`;

  const refresh = useCallback(() => setTick((n) => n + 1), []);
  useFocusEffect(refresh);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  useEffect(() => {
    let cancelled = false;
    const wanted = new Set(idsKey ? idsKey.split(',') : []);
    void (async () => {
      const base = {
        key: loadKey,
        events: [] as CalEvent[],
        missing: [] as LinkInfo[],
        unsynced: [] as DeviceCalendarInfo[],
        found: new Map<string, DeviceCalendarInfo>(),
        error: null,
      };
      try {
        const relevant = allLinks.filter((l) => wanted.has(l.profileId));
        if (relevant.length === 0) {
          if (!cancelled) setResult({ ...base, access: null });
          return;
        }
        const access = await getCalendarAccess();
        if (access !== 'granted') {
          if (!cancelled) setResult({ ...base, access });
          return;
        }
        const calendars = await listDeviceCalendars();
        const match = matchLinks(allLinks, calendars);
        // Found again under a new id (e.g. after restoring on another phone): remember it.
        // This changes the links, which reloads with the new ids.
        if (match.updates.length > 0) {
          updateCalendarLinks(match.updates);
          return;
        }
        const sources = relevant.flatMap((l) => {
          const calendar = match.found.get(l.id);
          return calendar ? [{ calendar, profileId: l.profileId }] : [];
        });
        const events = await listDeviceEvents(sources, from, to);
        if (!cancelled) {
          setResult({
            ...base,
            events,
            access,
            missing: match.missing.filter((l) => wanted.has(l.profileId)),
            unsynced: sources.filter((s) => !s.calendar.synced).map((s) => s.calendar),
            found: match.found,
          });
        }
      } catch (e) {
        if (!cancelled) setResult({ ...base, access: null, error: e instanceof Error ? e.message : String(e) });
      }
    })();
    return () => {
      cancelled = true;
    };
    // loadKey captures everything the load depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadKey]);

  const current = result?.key === loadKey ? result : null;
  // Keep showing the previous events while reloading, if they were for the same people and dates.
  const shown = current ?? (result && result.key.split('#').slice(0, 4).join('#') === loadKey.split('#').slice(0, 4).join('#') ? result : null);
  return {
    events: [...(shown?.events ?? []), ...annualOccurrences(dates, from, to)],
    loading: current === null,
    waiting: shown === null && withCalendars.length > 0,
    access: shown?.access ?? null,
    withCalendars,
    missing: shown?.missing ?? [],
    unsynced: shown?.unsynced ?? [],
    found: shown?.found ?? new Map(),
    error: shown?.error ?? null,
    refresh,
    requestAccess: () => {
      void requestCalendarAccess().then(refresh);
    },
  };
}
