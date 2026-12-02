/**
 * A week at a glance, sized for a phone: one row per day, and in it one thin lane per person
 * showing when they're busy (6 AM to midnight), with free-together times shaded behind.
 * Tapping a day opens it in the day view.
 */
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { AppText, Chip } from '@/components/ui';
import type { TablePersonRow } from '@/db/repo/diet';
import { addDays, type CalEvent, freeTimes, type Interval, minutesInto, occursOn, sameDay } from '@/lib/calendar';
import { space, useTheme } from '@/theme';

const AXIS_START = 6 * 60;
const AXIS_LEN = 18 * 60;
const LANE = 16;
const LANE_GAP = 3;
const AVATAR_COL = 24;
const TICKS = [9, 12, 15, 18, 21];

function pct(day: Date, t: number): number {
  const m = Math.min(AXIS_START + AXIS_LEN, Math.max(AXIS_START, minutesInto(day, t)));
  return ((m - AXIS_START) / AXIS_LEN) * 100;
}

function tickLabel(h: number): string {
  return new Date(2000, 0, 1, h).toLocaleTimeString([], { hour: 'numeric' });
}

export function WeekView({
  days,
  lanes,
  events,
  showFree,
  onDayPress,
}: {
  days: Date[];
  /** People with calendars, one lane each. */
  lanes: TablePersonRow[];
  events: CalEvent[];
  showFree: boolean;
  onDayPress: (day: Date) => void;
}) {
  const t = useTheme();
  const today = new Date();
  const laneEvents = events.filter((e) => !e.allDay);
  const allDay = events.filter((e) => e.allDay);

  return (
    <View style={{ gap: space.sm }}>
      {lanes.length > 0 && (
        <View style={styles.row}>
          <View style={{ width: AVATAR_COL }} />
          <View style={[styles.tracks, { height: 16 }]}>
            {TICKS.map((h) => (
              <AppText
                key={h}
                variant="small"
                color="muted"
                style={[styles.tick, { left: `${((h * 60 - AXIS_START) / AXIS_LEN) * 100}%` }]}>
                {tickLabel(h)}
              </AppText>
            ))}
          </View>
        </View>
      )}
      {days.map((day) => {
        const isToday = sameDay(day, today);
        const dayAllDay = allDay.filter((e) => occursOn(e, day));
        const dayEvents = laneEvents.filter((e) => occursOn(e, day));
        // All-day events count too when marked busy (a trip), so use everything on the day.
        const free: Interval[] = showFree && lanes.length > 0 ? freeTimes([...dayEvents, ...dayAllDay], day) : [];
        const label = `${day.toLocaleDateString([], { weekday: 'short' })} ${day.getDate()}`;
        return (
          <Pressable
            key={day.getTime()}
            onPress={() => onDayPress(day)}
            accessibilityRole="button"
            accessibilityLabel={`${day.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}: ${dayEvents.length + dayAllDay.length} events${free.length ? `, ${free.length} free ${free.length === 1 ? 'time' : 'times'}` : ''}. Open day`}
            style={({ pressed }) => [styles.day, { backgroundColor: t.surface, opacity: pressed ? 0.7 : 1 }]}>
            <View style={styles.dayHeader}>
              <AppText variant="bodyStrong" color={isToday ? 'accent' : 'primary'} style={{ minWidth: 56 }}>
                {label}
              </AppText>
              <View style={styles.chips}>
                {dayAllDay.slice(0, 2).map((e) => (
                  <Chip
                    key={e.key}
                    small
                    color={e.color}
                    label={`${e.source.kind === 'date' ? `${e.source.emoji} ` : ''}${e.title}`}
                  />
                ))}
                {dayAllDay.length > 2 && <Chip small label={`+${dayAllDay.length - 2}`} />}
              </View>
            </View>
            {lanes.length > 0 && (
              <View style={styles.row}>
                <View style={{ width: AVATAR_COL, gap: LANE_GAP }}>
                  {lanes.map((p) => (
                    <View key={p.id} style={{ height: LANE, justifyContent: 'center' }}>
                      <Avatar name={p.name} emoji={p.emoji} photoFile={p.avatarThumb} focus={p.avatarFocus} size={LANE} />
                    </View>
                  ))}
                </View>
                <View style={[styles.tracks, styles.slab, { gap: LANE_GAP, backgroundColor: t.surfaceAlt }]}>
                  {TICKS.map((h) => (
                    <View
                      key={h}
                      style={[styles.gridLine, { left: `${((h * 60 - AXIS_START) / AXIS_LEN) * 100}%`, backgroundColor: t.border }]}
                    />
                  ))}
                  {free.map((f) => (
                    <View
                      key={f.start}
                      style={[
                        styles.band,
                        { left: `${pct(day, f.start)}%`, width: `${pct(day, f.end) - pct(day, f.start)}%`, backgroundColor: t.tones.positive.bg },
                      ]}
                    />
                  ))}
                  {lanes.map((p) => (
                    <View key={p.id} style={styles.lane}>
                      {dayEvents
                        .filter((e) => e.profileId === p.id)
                        .map((e) => {
                          const left = pct(day, e.start);
                          const width = pct(day, e.end) - left;
                          if (width <= 0) return null;
                          return (
                            <View
                              key={e.key}
                              style={[
                                styles.block,
                                {
                                  left: `${left}%`,
                                  width: `${Math.max(width, 1.2)}%`,
                                  backgroundColor: e.color ?? t.accent,
                                  opacity: e.busy ? 0.9 : 0.4,
                                },
                              ]}
                            />
                          );
                        })}
                    </View>
                  ))}
                </View>
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

/** The 7 days of the week starting at `start`. */
export function weekDays(start: Date): Date[] {
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  tracks: { flex: 1, position: 'relative' },
  tick: { position: 'absolute', top: 0, fontSize: 10, transform: [{ translateX: -10 }] },
  day: { borderRadius: 12, padding: space.sm, gap: space.sm },
  dayHeader: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 28 },
  chips: { flex: 1, flexDirection: 'row', gap: space.xs, overflow: 'hidden' },
  gridLine: { position: 'absolute', top: 0, bottom: 0, width: StyleSheet.hairlineWidth },
  band: { position: 'absolute', top: 0, bottom: 0 },
  slab: { borderRadius: 4, overflow: 'hidden' },
  lane: { height: LANE },
  block: { position: 'absolute', top: 0, bottom: 0, borderRadius: 3 },
});
