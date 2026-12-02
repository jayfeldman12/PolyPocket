/**
 * Choose which of this phone's calendars belong to a person. Asks for (read-only) calendar
 * access the first time it opens.
 */
import { useEffect, useState } from 'react';
import { Alert, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { AppText, Button, Chip, Divider } from '@/components/ui';
import { type CalendarDraft, calendarOwners } from '@/db/repo/calendars';
import { type DeviceCalendarInfo, pickerGroups } from '@/lib/calendar';
import {
  type CalendarAccess,
  GOOGLE_SHARING_SETTING,
  listDeviceCalendars,
  requestCalendarAccess,
} from '@/lib/deviceCalendar';
import { radius, space, useTheme } from '@/theme';

import { turnOnSync } from './turnOnSync';

type Load =
  | { state: 'loading' }
  | { state: 'no-access'; access: CalendarAccess }
  | { state: 'ready'; calendars: DeviceCalendarInfo[] }
  | { state: 'error'; message: string };

export function CalendarPicker({
  visible,
  profileId,
  personName,
  value,
  onChange,
  onClose,
}: {
  visible: boolean;
  /** Null while creating a person. */
  profileId: string | null;
  personName: string;
  value: CalendarDraft[];
  onChange: (v: CalendarDraft[]) => void;
  onClose: () => void;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);
  // Accounts opened by tapping their header (ones you've connected from are always open).
  const [opened, setOpened] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    void (async () => {
      try {
        const access = await requestCalendarAccess();
        if (cancelled) return;
        if (access !== 'granted') {
          setLoad({ state: 'no-access', access });
          return;
        }
        const calendars = await listDeviceCalendars();
        if (!cancelled) setLoad({ state: 'ready', calendars });
      } catch (e) {
        if (!cancelled) setLoad({ state: 'error', message: e instanceof Error ? e.message : String(e) });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [visible, attempt]);

  // Calendars connected to other people (this person's are in `value`).
  const owners = visible ? calendarOwners() : new Map<string, { profileId: string; name: string; isSelf: boolean }>();
  const chosen = new Set(value.map((c) => c.calendarId));
  const who = personName.trim() || 'this person';

  const toggle = (c: DeviceCalendarInfo) => {
    if (chosen.has(c.id)) {
      onChange(value.filter((v) => v.calendarId !== c.id));
      return;
    }
    const add = () => onChange([...value, { calendarId: c.id, title: c.title, account: c.account }]);
    const owner = owners.get(c.id);
    if (owner && owner.profileId !== profileId) {
      const ownerName = owner.isSelf ? 'you' : owner.name;
      Alert.alert(
        `Move “${c.title}”?`,
        `It’s connected to ${ownerName}. A calendar can belong to one person, so it will move to ${who} when you save.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Move', onPress: add },
        ],
      );
    } else add();
  };

  // Calendars connected to anyone (or chosen here) mark their account as one you use.
  const connected = new Set([...owners.keys(), ...chosen]);
  const groups = load.state === 'ready' ? pickerGroups(load.calendars, connected) : [];
  // Before anything is connected there's no telling which account matters, so show them all.
  const noneUsed = !groups.some((g) => g.used);
  const toggleOpen = (account: string) =>
    setOpened((cur) => {
      const next = new Set(cur);
      if (next.has(account)) next.delete(account);
      else next.add(account);
      return next;
    });

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable
        style={[styles.backdrop, { backgroundColor: t.overlay }]}
        onPress={onClose}
        accessibilityLabel="Close"
      />
      <View style={[styles.sheet, { backgroundColor: t.surface, paddingBottom: insets.bottom + space.md }]}>
        <AppText variant="heading">Calendars for {who}</AppText>
        <AppText variant="small" color="secondary">
          These are the calendars on this phone. To add someone else’s, have them share it with your Google or iCloud
          account first. PolyPocket only reads their events; it never changes them.
        </AppText>

        {load.state === 'loading' && <AppText color="secondary">Loading…</AppText>}
        {load.state === 'error' && <AppText color="destructive">Couldn’t read calendars: {load.message}</AppText>}
        {load.state === 'no-access' && (
          <View style={{ gap: space.sm }}>
            <AppText>PolyPocket needs access to your calendars to connect them.</AppText>
            <Button
              title={load.access === 'blocked' ? 'Open Settings' : 'Allow access'}
              onPress={() => setAttempt((n) => n + 1)}
            />
          </View>
        )}
        {load.state === 'ready' && groups.length === 0 && <NoCalendars onRetry={() => setAttempt((n) => n + 1)} />}
        {groups.length > 0 && (
          <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: space.md }}>
            {groups.map(({ account, calendars: cals, used }) => {
              const open = noneUsed || used || opened.has(account);
              const name = account || 'On this phone';
              return (
                <View key={account} style={{ gap: space.xs }}>
                  {used || noneUsed ? (
                    <AppText variant="section" color="secondary">
                      {name}
                    </AppText>
                  ) : (
                    <Pressable
                      onPress={() => toggleOpen(account)}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: open }}
                      accessibilityLabel={`${name}, ${cals.length} ${cals.length === 1 ? 'calendar' : 'calendars'}`}
                      style={({ pressed }) => [styles.accountRow, { opacity: pressed ? 0.6 : 1 }]}>
                      <AppText variant="section" color="secondary" style={{ flex: 1 }} numberOfLines={1}>
                        {name}
                      </AppText>
                      <AppText variant="small" color="muted">
                        {cals.length}
                      </AppText>
                      <Icon
                        name="chevron"
                        size={14}
                        color={t.textMuted}
                        style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}
                      />
                    </Pressable>
                  )}
                  {open &&
                    cals.map((c, i) => {
                      const on = chosen.has(c.id);
                      const owner = owners.get(c.id);
                      const otherOwner = owner && owner.profileId !== profileId ? owner : null;
                      const notes = [
                        otherOwner && !on ? `Connected to ${otherOwner.isSelf ? 'you' : otherOwner.name}` : null,
                        c.synced ? null : 'Not syncing to this phone, so its events can’t show here',
                      ].filter(Boolean);
                      return (
                        <View key={c.id}>
                          {i > 0 && <Divider />}
                          <Pressable
                            onPress={() => toggle(c)}
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: on }}
                            style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}>
                            <View style={[styles.dot, { backgroundColor: c.color ?? t.textMuted }]} />
                            <View style={{ flex: 1, gap: 2 }}>
                              <AppText>{c.title}</AppText>
                              {notes.length > 0 && (
                                <AppText variant="small" color="secondary">
                                  {notes.join(' · ')}
                                </AppText>
                              )}
                              {!c.synced && Platform.OS === 'android' && (
                                <View style={{ alignItems: 'flex-start', marginTop: space.xs }}>
                                  <Chip
                                    small
                                    label="Turn on syncing"
                                    onPress={() => void turnOnSync([c]).then((ok) => ok && setAttempt((n) => n + 1))}
                                    accessibilityLabel={`Turn on syncing for ${c.title}`}
                                  />
                                </View>
                              )}
                            </View>
                            <View
                              style={[
                                styles.check,
                                {
                                  borderColor: on ? t.accent : t.border,
                                  backgroundColor: on ? t.accent : 'transparent',
                                },
                              ]}>
                              {on && <Icon name="check" size={16} color={t.onAccent} />}
                            </View>
                          </Pressable>
                        </View>
                      );
                    })}
                </View>
              );
            })}
          </ScrollView>
        )}
        <Button title="Done" onPress={onClose} />
      </View>
    </Modal>
  );
}

/**
 * Nothing in the phone's calendar storage. On Android that's usually Google Calendar's
 * "Share Google Calendar data with other apps" switch being off.
 */
function NoCalendars({ onRetry }: { onRetry: () => void }) {
  const t = useTheme();
  return (
    <View style={{ gap: space.sm }}>
      <AppText>No calendars found on this phone.</AppText>
      {Platform.OS === 'android' ? (
        <View style={[styles.info, { backgroundColor: t.accentSoft }]}>
          <Icon name="info" size={18} color={t.accent} />
          <View style={{ flex: 1, gap: space.xs }}>
            <AppText variant="small">
              Using Google Calendar? {GOOGLE_SHARING_SETTING} It can take a minute for them to show up here.
            </AppText>
          </View>
        </View>
      ) : (
        <AppText variant="small" color="secondary">
          Add an account with calendars in Settings → Calendar → Accounts, then try again.
        </AppText>
      )}
      <Button title="Check again" kind="secondary" onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1 },
  sheet: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: space.lg, gap: space.md },
  accountRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm, minHeight: 52 },
  dot: { width: 14, height: 14, borderRadius: 7 },
  check: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  info: { flexDirection: 'row', gap: space.sm, padding: space.md, borderRadius: radius.md },
});
