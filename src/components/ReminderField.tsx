/** "🔔 On the day ▾": picks when to be reminded about a date (src/lib/reminders.ts). */
import { Pressable, StyleSheet } from 'react-native';

import { type Reminder, REMINDER_CHOICES, reminderTitle } from '@/lib/fields';
import { radius, space, useTheme } from '@/theme';

import { Icon } from './Icon';
import { showOptions } from './OptionSheet';
import { AppText } from './ui';

export function ReminderField({ value, onChange, what }: { value: Reminder; onChange: (r: Reminder) => void; what: string }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Reminder for ${what}: ${reminderTitle(value)}. Change`}
      onPress={() =>
        showOptions({
          title: `Remind me about ${what}`,
          options: REMINDER_CHOICES.map((c) => ({ label: c.title, onPress: () => onChange(c.value) })),
        })
      }
      hitSlop={6}
      style={({ pressed }) => [
        styles.pill,
        { backgroundColor: value === null ? t.surfaceAlt : t.accentSoft, opacity: pressed ? 0.7 : 1 },
      ]}>
      <Icon name={value === null ? 'bellOff' : 'bell'} size={14} color={value === null ? t.textMuted : t.accent} />
      <AppText variant="small" style={{ color: value === null ? t.textSecondary : t.accent, fontWeight: '600' }}>
        {reminderTitle(value)}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.xs,
    paddingHorizontal: space.md,
    minHeight: 34,
    borderRadius: radius.pill,
  },
});
