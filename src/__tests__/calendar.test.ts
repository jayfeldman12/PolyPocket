import {
  addDays,
  agendaDays,
  allDayRange,
  annualOccurrences,
  type CalEvent,
  freeTimes,
  isBusy,
  layoutOverlaps,
  matchLinks,
  mergeIntervals,
  type PersonDate,
  pickerGroups,
  startOfWeek,
} from '@/lib/calendar';

const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime(); // December 2026

function ev(profileId: string, start: number, end: number, extra: Partial<CalEvent> = {}): CalEvent {
  return {
    key: `${profileId}:${start}`,
    profileId,
    title: 'Event',
    start,
    end,
    allDay: false,
    busy: true,
    color: null,
    location: null,
    notes: null,
    calendarTitle: null,
    source: { kind: 'device', eventId: 'e' },
    ...extra,
  };
}

describe('calendar dates', () => {
  const sam: PersonDate = { profileId: 'sam', name: 'Sam', isSelf: false, label: 'Birthday', isBirthday: true, value: { month: 12, day: 3, year: 1990 } };
  const anniv: PersonDate = { profileId: 'sam', name: 'Sam', isSelf: false, label: 'Anniversary', isBirthday: false, value: { month: 1, day: 2, year: 2020 } };
  const leap: PersonDate = { profileId: 'me', name: 'Jo', isSelf: true, label: 'Birthday', isBirthday: true, value: { month: 2, day: 29 } };

  it('repeats yearly within the range, without ages on birthdays', () => {
    const out = annualOccurrences([sam, anniv], new Date(2026, 11, 1), new Date(2027, 1, 1));
    expect(out.map((e) => [new Date(e.start).toDateString(), e.title, e.source.kind === 'date' && e.source.emoji])).toEqual([
      [new Date(2026, 11, 3).toDateString(), 'Sam’s birthday', '🎂'],
      [new Date(2027, 0, 2).toDateString(), 'Sam · Anniversary (7 years)', '💞'],
    ]);
    expect(out.every((e) => e.allDay && !e.busy)).toBe(true);
  });

  it('puts Feb 29 on Feb 28 in other years, and calls yours "Your birthday"', () => {
    const [e] = annualOccurrences([leap], new Date(2027, 0, 1), new Date(2027, 11, 31));
    expect(new Date(e.start).getDate()).toBe(28);
    expect(e.title).toBe('Your birthday');
  });

  it('skips years before the date happened', () => {
    expect(annualOccurrences([anniv], new Date(2019, 0, 1), new Date(2019, 11, 31))).toEqual([]);
  });
});

describe('calendar events', () => {
  it('counts timed events as busy unless free; all-day only when marked busy', () => {
    expect(isBusy(false, 'busy')).toBe(true);
    expect(isBusy(false, undefined)).toBe(true);
    expect(isBusy(false, 'free')).toBe(false);
    expect(isBusy(true, 'free')).toBe(false);
    expect(isBusy(true, 'busy')).toBe(true);
  });

  it('reads Android all-day events (UTC midnight) as local days', () => {
    const r = allDayRange(new Date(Date.UTC(2026, 11, 5)), new Date(Date.UTC(2026, 11, 7)), true);
    expect(new Date(r.start)).toEqual(new Date(2026, 11, 5));
    expect(new Date(r.end)).toEqual(new Date(2026, 11, 7));
    const local = allDayRange(new Date(2026, 11, 5), new Date(2026, 11, 5), false);
    expect(local.end - local.start).toBeGreaterThan(0);
  });

  it('weeks start on Sunday', () => {
    expect(startOfWeek(new Date(2026, 11, 3)).getDay()).toBe(0);
    expect(startOfWeek(new Date(2026, 11, 3)).getDate()).toBe(29); // Nov 29
  });

  it('lists days with events, all-day first, multi-day events on each day', () => {
    const trip = ev('a', new Date(2026, 11, 2).getTime(), new Date(2026, 11, 4).getTime(), { allDay: true, title: 'Trip' });
    const lunch = ev('a', at(2, 12), at(2, 13), { title: 'Lunch' });
    const days = agendaDays([lunch, trip], new Date(2026, 11, 1), new Date(2026, 11, 8));
    expect(days.map((d) => [d.day.getDate(), d.events.map((e) => e.title)])).toEqual([
      [2, ['Trip', 'Lunch']],
      [3, ['Trip']],
    ]);
  });
});

describe('free together', () => {
  const day = new Date(2026, 11, 3);

  it('merges overlapping busy times', () => {
    expect(mergeIntervals([{ start: 5, end: 8 }, { start: 1, end: 3 }, { start: 3, end: 6 }])).toEqual([{ start: 1, end: 8 }]);
  });

  it('finds every gap in the day when nobody is busy, however short', () => {
    const hm = (t: number) => `${new Date(t).getDate()} ${new Date(t).getHours()}:${String(new Date(t).getMinutes()).padStart(2, '0')}`;
    const events = [
      ev('a', at(3, 9), at(3, 17)),
      ev('b', at(3, 16), at(3, 18, 30)),
      ev('b', at(3, 19), at(3, 19, 30)), // leaves a 30-minute gap before it
      ev('a', at(3, 20), at(3, 21), { busy: false }), // marked free
    ];
    expect(freeTimes(events, day).map((f) => [hm(f.start), hm(f.end)])).toEqual([
      ['3 0:00', '3 9:00'],
      ['3 18:30', '3 19:00'],
      ['3 19:30', '4 0:00'],
    ]);
  });

  it('runs to the next midnight and stops at events crossing it', () => {
    const late = ev('a', at(3, 22), at(4, 2));
    expect(freeTimes([late], day)).toEqual([{ start: at(3, 0), end: at(3, 22) }]);
  });

  it('counts a busy all-day event (a trip) as the whole day, but not a free one', () => {
    const allDay = (busy: boolean) => ev('a', new Date(2026, 11, 3).getTime(), new Date(2026, 11, 4).getTime(), { allDay: true, busy });
    expect(freeTimes([allDay(true)], day)).toEqual([]);
    expect(freeTimes([allDay(false)], day)).toHaveLength(1);
  });

  it('is the whole day when nothing is planned', () => {
    expect(freeTimes([], day)).toEqual([{ start: at(3, 0), end: at(4, 0) }]);
  });
});

describe('day layout', () => {
  it('puts overlapping events side by side', () => {
    const a = ev('a', at(3, 9), at(3, 11));
    const b = ev('a', at(3, 10), at(3, 12));
    const c = ev('a', at(3, 11), at(3, 12));
    const d = ev('a', at(3, 13), at(3, 14));
    const out = new Map(layoutOverlaps([a, b, c, d]).map((x) => [x.event, [x.col, x.cols]]));
    expect(out.get(a)).toEqual([0, 2]);
    expect(out.get(b)).toEqual([1, 2]);
    expect(out.get(c)).toEqual([0, 2]); // reuses a's column once it ends
    expect(out.get(d)).toEqual([0, 1]);
  });
});

describe('matching calendars on this phone', () => {
  const cal = (id: string, title: string, account = 'me@example.com') => ({ id, title, account, color: null, synced: true });
  const link = (id: string, calendarId: string, title: string, account = 'me@example.com') => ({ id, profileId: 'p', calendarId, title, account });

  it('keeps links whose calendar is here, and records renames', () => {
    const r = matchLinks([link('l1', '1', 'Old name')], [cal('1', 'New name')]);
    expect(r.found.get('l1')?.id).toBe('1');
    expect(r.updates).toEqual([{ linkId: 'l1', calendarId: '1', title: 'New name', account: 'me@example.com' }]);
  });

  it('finds a calendar again by title and account (another phone)', () => {
    const r = matchLinks([link('l1', '99', 'Sam')], [cal('4', 'Sam'), cal('5', 'Sam', 'other@example.com')]);
    expect(r.updates).toEqual([{ linkId: 'l1', calendarId: '4', title: 'Sam', account: 'me@example.com' }]);
    expect(r.missing).toEqual([]);
  });

  it('reports missing calendars, and never guesses between two matches or takes a claimed one', () => {
    const r = matchLinks(
      [link('l1', '99', 'Sam'), link('l2', '4', 'Sam'), link('l3', '98', 'Gone')],
      [cal('4', 'Sam'), cal('6', 'Sam'), cal('7', 'Sam')],
    );
    expect(r.found.get('l2')?.id).toBe('4');
    expect(r.missing.map((l) => l.id)).toEqual(['l1', 'l3']);
  });

  it('doesn’t trust an id that now belongs to a different calendar', () => {
    // Alex's calendar was id 3; after calendars were removed and re-added, 3 is "Holidays" on
    // another account and Alex's is 4.
    const r = matchLinks(
      [{ ...link('l1', '3', 'Alex', 'alex@x'), profileId: 'alex' }, link('l2', '2', 'Work')],
      [cal('2', 'Work'), cal('3', 'Holidays'), cal('4', 'Alex', 'alex@x')],
    );
    expect(r.found.get('l1')?.id).toBe('4');
    expect(r.found.get('l2')?.id).toBe('2');
    expect(r.updates).toEqual([{ linkId: 'l1', calendarId: '4', title: 'Alex', account: 'alex@x' }]);
  });

  it('prefers the calendar with the same name over a reused id in the same account', () => {
    const r = matchLinks([link('l1', '3', 'Work')], [cal('3', 'Birthdays'), cal('7', 'Work')]);
    expect(r.found.get('l1')?.id).toBe('7');
  });

  it('reports a link missing rather than adopting another account’s calendar', () => {
    const r = matchLinks([link('l1', '3', 'Gone')], [cal('3', 'Other', 'someone@else')]);
    expect(r.missing.map((l) => l.id)).toEqual(['l1']);
  });

  it('handles day arithmetic across months', () => {
    expect(addDays(new Date(2026, 11, 31), 1)).toEqual(new Date(2027, 0, 1));
  });
});

describe('calendar picker groups', () => {
  const cal = (id: string, title: string, account: string, synced = true) => ({ id, title, account, color: null, synced });
  const cals = [
    cal('1', 'Holidays', 'b@x', false),
    cal('2', 'Personal', 'b@x'),
    cal('3', 'Work', 'a@x'),
    cal('4', 'Book club', 'b@x'),
  ];

  it('lists accounts alphabetically until one has a connected calendar, then that one first', () => {
    expect(pickerGroups(cals, new Set()).map((g) => [g.account, g.used])).toEqual([
      ['a@x', false],
      ['b@x', false],
    ]);
    expect(pickerGroups(cals, new Set(['2'])).map((g) => [g.account, g.used])).toEqual([
      ['b@x', true],
      ['a@x', false],
    ]);
  });

  it('puts calendars that sync first', () => {
    expect(pickerGroups(cals, new Set())[1].calendars.map((c) => c.title)).toEqual(['Book club', 'Personal', 'Holidays']);
  });
});
