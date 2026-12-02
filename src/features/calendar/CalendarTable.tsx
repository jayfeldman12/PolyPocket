/**
 * Table tab, calendar view (docs/SPEC.md §8.5): the chosen people's calendars together, as an
 * upcoming list, a week, or a day, with the times everyone is free shaded in.
 */
import { type ReactNode, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { Segmented } from '@/components/Segmented';
import { AppText, Button, Card, Chip, EmptyState, HeaderTextButton, IconButton } from '@/components/ui';
import type { TablePersonRow } from '@/db/repo/diet';
import { addDays, agendaDays, type CalEvent, formatDayHeading, formatShortDate, sameDay, startOfDay, startOfWeek } from '@/lib/calendar';
import { space, useTheme } from '@/theme';

import { AgendaList } from './AgendaList';
import { CalendarNotices } from './CalendarNotices';
import { DayView } from './DayView';
import { EventSheet } from './EventSheet';
import { useCalendarEvents } from './useCalendarEvents';
import { WeekView, weekDays } from './WeekView';

type Mode = 'list' | 'week' | 'day';
const PAGE_WEEKS = 4;

export function CalendarTable({
  heading,
  filters,
  allPeople,
  people,
  topInset,
}: {
  heading: ReactNode;
  filters: ReactNode;
  allPeople: TablePersonRow[];
  people: TablePersonRow[];
  topInset: number;
}) {
  const t = useTheme();
  const [mode, setMode] = useState<Mode>('week');
  const [today] = useState(() => startOfDay(new Date()));
  const [anchor, setAnchor] = useState(today);
  const [listWeeks, setListWeeks] = useState(PAGE_WEEKS);
  const [showFree, setShowFree] = useState(true);
  const [selected, setSelected] = useState<CalEvent | null>(null);
  // Finding time for you and someone else is the point, so you stay in whatever the filter.
  const [withYou, setWithYou] = useState(true);
  const self = allPeople.find((p) => p.isSelf);
  const youFiltered = !!self && !people.some((p) => p.id === self.id);
  const shown = withYou && youFiltered ? [self, ...people] : people;

  const weekStart = startOfWeek(anchor);
  const from = mode === 'list' ? today : mode === 'week' ? weekStart : anchor;
  const to = mode === 'list' ? addDays(today, listWeeks * 7) : mode === 'week' ? addDays(weekStart, 7) : addDays(anchor, 1);
  const data = useCalendarEvents(
    shown.map((p) => p.id),
    from,
    to,
  );
  const byId = new Map(allPeople.map((p) => [p.id, p]));
  const lanes = data.withCalendars.map((id) => byId.get(id)!).filter(Boolean);
  const freeLabel = lanes.length > 1 ? 'Free together' : 'Free';

  const step = (dir: 1 | -1) => setAnchor((a) => addDays(a, dir * (mode === 'week' ? 7 : 1)));
  const rangeLabel =
    mode === 'week'
      ? `${formatShortDate(weekStart)} – ${formatShortDate(addDays(weekStart, 6))}`
      : formatDayHeading(anchor, today);
  const showingToday = mode === 'week' ? sameDay(weekStart, startOfWeek(today)) : sameDay(anchor, today);

  const noCalendars = lanes.length === 0 && !data.loading && (
    <Card>
      <AppText color="secondary">
        {shown.length === 0
          ? 'Nobody matches this filter.'
          : 'None of these people have a calendar connected. Connect one in someone’s Info to see their events here. Birthdays and other dates still show.'}
      </AppText>
    </Card>
  );

  const top = (
    <View style={[styles.top, { paddingTop: topInset }]}>
      {heading}
      {filters}
      <Segmented
        accessibilityLabel="Calendar layout"
        options={[
          { key: 'list', title: 'List' },
          { key: 'week', title: 'Week' },
          { key: 'day', title: 'Day' },
        ]}
        value={mode}
        onChange={setMode}
      />
      {mode !== 'list' && (
        <View style={styles.nav}>
          <IconButton icon="back" label={mode === 'week' ? 'Previous week' : 'Previous day'} onPress={() => step(-1)} />
          <AppText variant="bodyStrong" style={{ flex: 1, textAlign: 'center' }} accessibilityRole="header">
            {rangeLabel}
          </AppText>
          <IconButton icon="chevron" label={mode === 'week' ? 'Next week' : 'Next day'} onPress={() => step(1)} />
        </View>
      )}
      {mode !== 'list' && (
        <View style={styles.options}>
          {lanes.length > 0 && (
            <Chip
              small
              tone={showFree ? 'positive' : undefined}
              label={`${showFree ? '✓ ' : ''}${freeLabel}`}
              onPress={() => setShowFree((v) => !v)}
              accessibilityLabel={`${showFree ? 'Hide' : 'Show'} when ${lanes.length > 1 ? 'everyone is' : 'they’re'} free`}
            />
          )}
          {youFiltered && (
            <Chip
              small
              selected={withYou}
              label="With you"
              onPress={() => setWithYou((v) => !v)}
              accessibilityLabel={withYou ? 'Hide your own calendar' : 'Include your own calendar'}
            />
          )}
          <View style={{ flex: 1 }} />
          {!showingToday && <HeaderTextButton title="Today" onPress={() => setAnchor(today)} />}
        </View>
      )}
    </View>
  );

  const sheet = (
    <EventSheet event={selected} person={selected ? byId.get(selected.profileId) : undefined} onClose={() => setSelected(null)} />
  );

  if (mode === 'day') {
    return (
      <View style={[styles.fill, { backgroundColor: t.background }]}>
        {top}
        <View style={styles.pad}>
          <CalendarNotices data={data} />
          {noCalendars}
        </View>
        <DayView day={anchor} lanes={lanes} events={data.events} showFree={showFree} freeLabel={freeLabel} onEventPress={setSelected} />
        {sheet}
      </View>
    );
  }

  const days = mode === 'list' ? agendaDays(data.events, from, to) : [];
  return (
    <ScrollView
      style={styles.fill}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={false} onRefresh={data.refresh} />}>
      {top}
      <View style={[styles.pad, { gap: space.md }]}>
        <CalendarNotices data={data} />
        {noCalendars}
        {mode === 'week' ? (
          <WeekView
            days={weekDays(weekStart)}
            lanes={lanes}
            events={data.events}
            showFree={showFree}
            onDayPress={(day) => {
              setAnchor(day);
              setMode('day');
            }}
          />
        ) : (
          <>
            {days.length === 0 && !data.loading ? (
              <EmptyState emoji="🗓️" title="Nothing coming up" body={`No events in the next ${listWeeks} weeks.`} />
            ) : (
              <AgendaList days={days} people={byId} showPeople onPress={setSelected} />
            )}
            <Button title="Show more" kind="secondary" onPress={() => setListWeeks((w) => w + PAGE_WEEKS)} />
          </>
        )}
        {mode === 'week' && lanes.length > 0 && (
          <AppText variant="small" color="muted">
            Tap a day to see it hour by hour. Shaded: when {lanes.length > 1 ? 'everyone is' : 'they’re'} free.
          </AppText>
        )}
      </View>
      {sheet}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: { paddingHorizontal: space.lg, gap: space.md, paddingBottom: space.md },
  pad: { paddingHorizontal: space.lg },
  content: { paddingBottom: space.xxl * 2 },
  nav: { flexDirection: 'row', alignItems: 'center' },
  options: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 32 },
});
