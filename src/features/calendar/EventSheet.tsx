/** Details of one calendar event or date, with "Open in Calendar" for phone events. */
import { Alert, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { AppText, Button } from '@/components/ui';
import type { TablePersonRow } from '@/db/repo/diet';
import { type CalEvent, formatDayHeading, formatEventTime } from '@/lib/calendar';
import { openDeviceEvent } from '@/lib/deviceCalendar';
import { radius, space, useTheme } from '@/theme';

export function EventSheet({
  event,
  person,
  onClose,
}: {
  event: CalEvent | null;
  person: TablePersonRow | undefined;
  onClose: () => void;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const source = event?.source;
  return (
    <Modal visible={!!event} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={[styles.backdrop, { backgroundColor: t.overlay }]} onPress={onClose} accessibilityLabel="Close" />
      {event && (
        <View style={[styles.sheet, { backgroundColor: t.surface, paddingBottom: insets.bottom + space.md }]}>
          <View style={styles.titleRow}>
            {source?.kind === 'date' ? (
              <AppText style={{ fontSize: 22 }}>{source.emoji}</AppText>
            ) : (
              <View style={[styles.dot, { backgroundColor: event.color ?? t.accent }]} />
            )}
            <AppText variant="heading" style={{ flex: 1 }} accessibilityRole="header">
              {event.title}
            </AppText>
          </View>
          <AppText color="secondary">
            {formatDayHeading(new Date(event.start))} · {formatEventTime(event)}
          </AppText>
          {person && (
            <View style={styles.person}>
              <Avatar name={person.name} emoji={person.emoji} photoFile={person.avatarThumb} focus={person.avatarFocus} size={28} />
              <AppText style={{ flex: 1 }}>
                {person.isSelf ? 'You' : person.name}
                {/* The calendar's name, unless it's just the person's name again. */}
                {event.calendarTitle && event.calendarTitle.trim().toLowerCase() !== person.name.trim().toLowerCase() ? (
                  <AppText color="secondary"> · {event.calendarTitle}</AppText>
                ) : null}
              </AppText>
            </View>
          )}
          {(event.location || event.notes) && (
            <ScrollView style={{ maxHeight: 240 }} contentContainerStyle={{ gap: space.sm }}>
              {event.location && <AppText>📍 {event.location}</AppText>}
              {event.notes && <AppText color="secondary">{event.notes}</AppText>}
            </ScrollView>
          )}
          <View style={styles.actions}>
            {source?.kind === 'device' && (
              <Button
                title="Open in Calendar"
                kind="secondary"
                style={{ flex: 1 }}
                onPress={() =>
                  openDeviceEvent(source.eventId, event.start).catch((e: unknown) =>
                    Alert.alert('Couldn’t open the event', e instanceof Error ? e.message : String(e)),
                  )
                }
              />
            )}
            <Button title="Close" kind="plain" onPress={onClose} style={{ flex: source?.kind === 'device' ? 0 : 1 }} />
          </View>
        </View>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1 },
  sheet: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: space.lg, gap: space.md },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  dot: { width: 14, height: 14, borderRadius: 7 },
  person: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  actions: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
});
