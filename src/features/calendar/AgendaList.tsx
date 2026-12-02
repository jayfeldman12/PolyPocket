/** Upcoming events grouped by day ("Today", "Tomorrow", "Wednesday, Dec 3"…). */
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { AppText, Card, Divider } from '@/components/ui';
import type { TablePersonRow } from '@/db/repo/diet';
import { type CalEvent, formatDayHeading, formatEventTime } from '@/lib/calendar';
import { space, useTheme } from '@/theme';

export function AgendaList({
  days,
  people,
  showPeople,
  onPress,
}: {
  days: { day: Date; events: CalEvent[] }[];
  /** For avatars and names. */
  people: Map<string, TablePersonRow>;
  /** Show whose event each is (the Table tab); a profile's own tab doesn't need it. */
  showPeople: boolean;
  onPress: (e: CalEvent) => void;
}) {
  return (
    <View style={{ gap: space.lg }}>
      {days.map(({ day, events }) => (
        <View key={day.getTime()} style={{ gap: space.sm }}>
          <AppText variant="section" color="secondary" accessibilityRole="header">
            {formatDayHeading(day)}
          </AppText>
          <Card style={{ gap: 0, paddingVertical: space.xs }}>
            {events.map((e, i) => (
              <View key={e.key}>
                {i > 0 && <Divider />}
                <EventRow event={e} person={showPeople ? people.get(e.profileId) : undefined} onPress={() => onPress(e)} />
              </View>
            ))}
          </Card>
        </View>
      ))}
    </View>
  );
}

function EventRow({ event, person, onPress }: { event: CalEvent; person?: TablePersonRow; onPress: () => void }) {
  const t = useTheme();
  const who = person ? (person.isSelf ? 'You' : person.name) : null;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${event.title}, ${formatEventTime(event)}${who ? `, ${who}` : ''}`}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}>
      {event.source.kind === 'date' ? (
        <AppText style={styles.emoji}>{event.source.emoji}</AppText>
      ) : (
        <View style={[styles.bar, { backgroundColor: event.color ?? t.accent }]} />
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <AppText numberOfLines={2}>{event.title}</AppText>
        <AppText variant="small" color="secondary">
          {formatEventTime(event)}
          {event.location ? ` · ${event.location}` : ''}
        </AppText>
      </View>
      {person && (
        <View style={styles.who}>
          <Avatar name={person.name} emoji={person.emoji} photoFile={person.avatarThumb} focus={person.avatarFocus} size={24} />
          <AppText variant="small" color="secondary" numberOfLines={1} style={{ maxWidth: 80 }}>
            {who}
          </AppText>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm, minHeight: 52 },
  bar: { width: 4, alignSelf: 'stretch', borderRadius: 2, marginVertical: 2, marginHorizontal: 6 },
  emoji: { fontSize: 16, width: 16, textAlign: 'center' },
  who: { alignItems: 'center', gap: 2 },
});
