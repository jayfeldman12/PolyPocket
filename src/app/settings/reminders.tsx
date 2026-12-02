/**
 * Settings → Reminders (docs/SPEC.md §8.1): turn date reminders on or off, choose when they
 * arrive and whether they name people, and see what's coming up. Which dates remind is set on
 * each date in a person's Info.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState, Platform, ScrollView, StyleSheet, View } from 'react-native';

import { showOptions } from '@/components/OptionSheet';
import { AppText, Button, Card, Divider, ListRow, Section, ToggleRow } from '@/components/ui';
import { useDbQuery } from '@/db/live';
import { listPersonDates } from '@/db/repo/calendars';
import { getSetting, setSetting } from '@/db/repo/settings';
import {
  getNotificationAccess,
  type NotificationAccess,
  reminderSettings,
  requestNotificationAccess,
  rescheduleReminders,
  setRemindersEnabled,
} from '@/features/reminders/scheduler';
import { formatTime } from '@/lib/calendar';
import { planReminders } from '@/lib/reminders';
import { space, useTheme } from '@/theme';

const TIMES = [7, 8, 9, 10, 12, 17, 19, 21].map((hour) => ({ hour, minute: 0 }));
const timeLabel = (t: { hour: number; minute: number }) => formatTime(new Date(2000, 0, 1, t.hour, t.minute));

export default function RemindersScreen() {
  const t = useTheme();
  const enabled = useDbQuery(() => getSetting('remindersEnabled'));
  const time = useDbQuery(() => getSetting('reminderTime'));
  const showNames = useDbQuery(() => getSetting('reminderShowNames'));
  // Recomputed on every data or settings change (useDbQuery re-runs then).
  const upcoming = useDbQuery(() => {
    // The next one per date (the plan also holds the following year's).
    const seen = new Set<string>();
    return planReminders(listPersonDates(), new Date(), reminderSettings())
      .filter((r) => {
        const date = r.key.slice(0, r.key.lastIndexOf(':'));
        if (seen.has(date)) return false;
        seen.add(date);
        return true;
      })
      .slice(0, 8);
  });
  const [access, setAccess] = useState<NotificationAccess | null>(null);

  // Re-check when coming back from the phone's settings.
  const check = useCallback(() => {
    void getNotificationAccess().then(setAccess);
  }, []);
  useFocusEffect(check);
  useFocusEffect(
    useCallback(() => {
      const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
      return () => sub.remove();
    }, [check]),
  );

  const change = <K extends 'remindersEnabled' | 'reminderTime' | 'reminderShowNames'>(
    key: K,
    value: Parameters<typeof setSetting<K>>[1],
  ) => {
    setSetting(key, value);
    void rescheduleReminders();
  };

  const allow = async () => {
    setSetting('remindersAsked', true, { notify: false });
    setAccess(await requestNotificationAccess());
  };

  return (
    <ScrollView style={{ backgroundColor: t.background }} contentContainerStyle={styles.content}>
      <Card style={{ gap: space.sm }}>
        <ToggleRow
          label="Date reminders"
          description="A notification on birthdays, anniversaries and other dates you choose."
          value={enabled}
          onValueChange={(v) => {
            setRemindersEnabled(v);
            if (v && access !== 'granted') void allow();
          }}
        />
        {enabled && access !== null && access !== 'granted' && (
          <View style={[styles.warning, { backgroundColor: t.tones.warning.bg }]}>
            <AppText style={{ color: t.tones.warning.fg }}>
              {access === 'blocked'
                ? 'Notifications are turned off for PolyPocket, so reminders can’t appear. Turn them on in Settings.'
                : 'PolyPocket needs permission to show notifications.'}
            </AppText>
            <Button
              title={access === 'blocked' ? 'Open Settings' : 'Allow notifications'}
              kind="secondary"
              onPress={() => void allow()}
            />
          </View>
        )}
        {enabled && (
          <>
            <Divider />
            <ListRow
              title="Time"
              subtitle={timeLabel(time)}
              icon="bell"
              onPress={() =>
                showOptions({
                  title: 'Reminders arrive at',
                  options: TIMES.map((opt) => ({ label: timeLabel(opt), onPress: () => change('reminderTime', opt) })),
                })
              }
            />
            <Divider />
            <ToggleRow
              label="Show names"
              description="Name the person and the date, e.g. “Sam’s birthday”, including on the lock screen. Off: just “A birthday”."
              value={showNames}
              onValueChange={(v) => change('reminderShowNames', v)}
            />
          </>
        )}
      </Card>

      <AppText variant="small" color="secondary">
        Birthdays remind on the day, and so do dates labeled “Anniversary” when you add them. Change any date’s reminder
        in that person’s Info.
        {Platform.OS === 'android' ? ' To save battery, Android may deliver them up to an hour after the time you set.' : ''}
      </AppText>

      {enabled && (
        <Section title="Coming up">
          {upcoming.length === 0 ? (
            <AppText color="secondary">No reminders set yet.</AppText>
          ) : (
            <Card style={{ gap: 0, paddingVertical: space.xs }}>
              {upcoming.map((r, i) => (
                <View key={r.key}>
                  {i > 0 && <Divider />}
                  <View style={styles.row}>
                    <AppText style={{ flex: 1 }} numberOfLines={1}>
                      {r.title}
                    </AppText>
                    <AppText variant="small" color="secondary">
                      {new Date(r.fireAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                    </AppText>
                  </View>
                </View>
              ))}
            </Card>
          )}
        </Section>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl * 2 },
  warning: { borderRadius: 12, padding: space.md, gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm, minHeight: 44 },
});
