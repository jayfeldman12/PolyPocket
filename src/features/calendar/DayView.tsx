/**
 * One day, one column per person, on a scrolling 24-hour timeline. Free-together times are
 * shaded across all columns. Scrolls sideways when there are more people than fit.
 */
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { AppText, Chip } from '@/components/ui';
import type { TablePersonRow } from '@/db/repo/diet';
import {
  type CalEvent,
  formatEventTime,
  formatTime,
  freeTimes,
  layoutOverlaps,
  minutesInto,
  occursOn,
  sameDay,
} from '@/lib/calendar';
import { chipBackground, readableChipText } from '@/lib/labelColors';
import { space, useTheme } from '@/theme';

const HOUR = 48;
const GUTTER = 44;
const MIN_COL = 104;

export function DayView({
  day,
  lanes,
  events,
  showFree,
  freeLabel,
  onEventPress,
}: {
  day: Date;
  /** People with calendars, one column each. */
  lanes: TablePersonRow[];
  events: CalEvent[];
  showFree: boolean;
  freeLabel: string;
  onEventPress: (e: CalEvent) => void;
}) {
  const t = useTheme();
  const [width, setWidth] = useState(0);
  const dayEvents = events.filter((e) => occursOn(e, day));
  const allDay = dayEvents.filter((e) => e.allDay);
  const timed = dayEvents.filter((e) => !e.allDay);
  // All-day events count too when marked busy (a trip).
  const free = showFree && lanes.length > 0 ? freeTimes(dayEvents, day) : [];
  const n = Math.max(1, lanes.length);
  const colW = width ? Math.max(MIN_COL, (width - GUTTER) / n) : MIN_COL;
  const contentW = GUTTER + colW * n;
  const now = useNow();
  const isToday = sameDay(day, now);
  const nowY = (minutesInto(day, now) / 60) * HOUR;
  // Start scrolled to just before the first event (or 8 AM).
  const firstHour = Math.min(8, ...timed.map((e) => Math.floor(minutesInto(day, e.start) / 60)));
  const initialY = Math.max(0, (firstHour - 0.5) * HOUR);
  // Dates and all-day events that belong to nobody with a column (e.g. birthdays) go first.
  const unplaced = allDay.filter((e) => !lanes.some((p) => p.id === e.profileId));

  return (
    <View style={{ flex: 1 }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {unplaced.length > 0 && (
        <View style={[styles.unplaced, { paddingLeft: space.lg }]}>
          {unplaced.map((e) => (
            <Chip key={e.key} small label={`${e.source.kind === 'date' ? `${e.source.emoji} ` : ''}${e.title}`} onPress={() => onEventPress(e)} />
          ))}
        </View>
      )}
      <ScrollView horizontal scrollEnabled={contentW > width + 1} showsHorizontalScrollIndicator={false}>
        <View style={{ width: Math.max(contentW, width), flex: 1 }}>
          <View style={[styles.header, { borderBottomColor: t.border }]}>
            <View style={{ width: GUTTER }} />
            {lanes.map((p) => (
              <View key={p.id} style={[styles.colHeader, { width: colW }]}>
                <View style={styles.who}>
                  <Avatar name={p.name} emoji={p.emoji} photoFile={p.avatarThumb} focus={p.avatarFocus} size={22} />
                  <AppText variant="small" numberOfLines={1} style={{ flexShrink: 1, fontWeight: '600' }}>
                    {p.isSelf ? 'You' : p.name}
                  </AppText>
                </View>
                {allDay
                  .filter((e) => e.profileId === p.id)
                  .map((e) => (
                    <Chip
                      key={e.key}
                      small
                      color={e.color}
                      label={`${e.source.kind === 'date' ? `${e.source.emoji} ` : ''}${e.title}`}
                      onPress={() => onEventPress(e)}
                    />
                  ))}
              </View>
            ))}
          </View>
          <ScrollView contentOffset={{ x: 0, y: initialY }} style={{ flex: 1 }}>
            <View style={{ height: 24 * HOUR + space.lg, flexDirection: 'row' }}>
              <View style={{ width: GUTTER }}>
                {Array.from({ length: 23 }, (_, i) => i + 1).map((h) => (
                  <Text key={h} style={[styles.hour, { top: h * HOUR - 7, color: t.textMuted }]}>
                    {formatTime(new Date(2000, 0, 1, h))}
                  </Text>
                ))}
              </View>
              <View style={{ width: colW * n, height: 24 * HOUR }}>
                {Array.from({ length: 23 }, (_, i) => i + 1).map((h) => (
                  <View key={h} style={[styles.hourLine, { top: h * HOUR, backgroundColor: t.border }]} />
                ))}
                {lanes.map((p, i) =>
                  i > 0 ? <View key={p.id} style={[styles.colLine, { left: i * colW, backgroundColor: t.border }]} /> : null,
                )}
                {free.map((f) => {
                  const top = (minutesInto(day, f.start) / 60) * HOUR;
                  const height = ((f.end - f.start) / 3_600_000) * HOUR;
                  return (
                    <View
                      key={f.start}
                      accessible
                      accessibilityLabel={`${freeLabel}, ${formatTime(f.start)} to ${formatTime(f.end)}`}
                      style={[styles.band, { top, height, backgroundColor: t.tones.positive.bg }]}>
                      <AppText variant="small" style={{ color: t.tones.positive.fg, fontWeight: '600' }}>
                        {freeLabel} · {formatTime(f.start)} – {formatTime(f.end)}
                      </AppText>
                    </View>
                  );
                })}
                {lanes.map((p, i) =>
                  layoutOverlaps(timed.filter((e) => e.profileId === p.id)).map(({ event: e, col, cols }) => {
                    const top = (minutesInto(day, e.start) / 60) * HOUR;
                    const height = Math.max(20, ((minutesInto(day, e.end) - minutesInto(day, e.start)) / 60) * HOUR - 2);
                    const w = (colW - 6) / cols;
                    const color = e.color ?? t.accent;
                    return (
                      <Pressable
                        key={e.key}
                        onPress={() => onEventPress(e)}
                        accessibilityRole="button"
                        accessibilityLabel={`${p.isSelf ? 'You' : p.name}: ${e.title}, ${formatEventTime(e)}`}
                        style={[
                          styles.event,
                          {
                            top,
                            height,
                            left: i * colW + 3 + col * w,
                            width: w - 2,
                            backgroundColor: chipBackground(color, t.surface),
                            borderLeftColor: color,
                            opacity: e.busy ? 1 : 0.65,
                          },
                        ]}>
                        <Text numberOfLines={height > 36 ? 2 : 1} style={[styles.eventTitle, { color: readableChipText(color, t.surface, t.dark) }]}>
                          {e.title}
                        </Text>
                        {height > 44 && (
                          <Text numberOfLines={1} style={[styles.eventTime, { color: t.textSecondary }]}>
                            {formatTime(e.start)}
                          </Text>
                        )}
                      </Pressable>
                    );
                  }),
                )}
                {isToday && <View style={[styles.now, { top: nowY, backgroundColor: t.destructive }]} />}
              </View>
            </View>
          </ScrollView>
        </View>
      </ScrollView>
    </View>
  );
}

/** The current time, updated every minute (for the "now" line). */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

const styles = StyleSheet.create({
  unplaced: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, paddingBottom: space.sm, paddingRight: space.lg },
  header: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, paddingBottom: space.xs },
  colHeader: { paddingHorizontal: 3, gap: space.xs },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  hour: { position: 'absolute', right: 6, fontSize: 11 },
  hourLine: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth },
  colLine: { position: 'absolute', top: 0, bottom: 0, width: StyleSheet.hairlineWidth },
  band: { position: 'absolute', left: 0, right: 0, paddingHorizontal: space.sm, paddingTop: 2, overflow: 'hidden', opacity: 0.85 },
  event: { position: 'absolute', borderRadius: 6, borderLeftWidth: 3, paddingHorizontal: 4, paddingVertical: 2, overflow: 'hidden' },
  eventTitle: { fontSize: 12, fontWeight: '600' },
  eventTime: { fontSize: 11 },
  now: { position: 'absolute', left: 0, right: 0, height: 2 },
});
