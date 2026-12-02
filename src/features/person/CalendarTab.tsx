/** A person's Calendar tab: what's coming up on their connected calendars, plus their dates. */
import { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet } from 'react-native';

import { AppText, Button, EmptyState } from '@/components/ui';
import { useDbQuery } from '@/db/live';
import { listTablePeople } from '@/db/repo/diet';
import { AgendaList } from '@/features/calendar/AgendaList';
import { CalendarNotices } from '@/features/calendar/CalendarNotices';
import { EventSheet } from '@/features/calendar/EventSheet';
import { useCalendarEvents } from '@/features/calendar/useCalendarEvents';
import { addDays, agendaDays, type CalEvent, startOfDay } from '@/lib/calendar';
import { space } from '@/theme';

const PAGE_WEEKS = 4;

export function CalendarTab({ profileId }: { profileId: string }) {
  const people = useDbQuery(() => new Map(listTablePeople().map((p) => [p.id, p])));
  const [today] = useState(() => startOfDay(new Date()));
  const [weeks, setWeeks] = useState(PAGE_WEEKS);
  const to = addDays(today, weeks * 7);
  const data = useCalendarEvents([profileId], today, to);
  const [selected, setSelected] = useState<CalEvent | null>(null);
  const days = agendaDays(data.events, today, to);

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={false} onRefresh={data.refresh} />}>
      <CalendarNotices data={data} />
      {days.length === 0 && !data.loading ? (
        <EmptyState emoji="🗓️" title="Nothing coming up" body={`No events in the next ${weeks} weeks.`} />
      ) : (
        <AgendaList days={days} people={people} showPeople={false} onPress={setSelected} />
      )}
      {(days.length > 0 || !data.loading) && (
        <>
          <AppText variant="small" color="muted" style={{ textAlign: 'center' }}>
            Showing the next {weeks} weeks
          </AppText>
          <Button title="Show more" kind="secondary" onPress={() => setWeeks((w) => w + PAGE_WEEKS)} />
        </>
      )}
      <EventSheet event={selected} person={selected ? people.get(selected.profileId) : undefined} onClose={() => setSelected(null)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl * 2 },
});
