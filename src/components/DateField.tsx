/**
 * Month + day picker with an optional year. Platform date pickers can't express
 * "March 4, year unknown", which is the common case for birthdays.
 */
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { KeyboardAvoidingView, KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { type DateValue, daysInMonth, formatDate, MONTH_NAMES } from '@/lib/fields';
import { radius, space, useTheme } from '@/theme';

import { AppText, Button, Chip, HeaderTextButton, TextField } from './ui';

export function DateField({
  label,
  value,
  onChange,
}: {
  label?: string;
  value: DateValue | null;
  onChange: (v: DateValue | null) => void;
}) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: space.xs }}>
      {label && (
        <AppText variant="small" color="secondary">
          {label}
        </AppText>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label ?? 'Date'}: ${value ? formatDate(value) : 'not set'}. Change`}
        onPress={() => setOpen(true)}
        style={[styles.field, { backgroundColor: t.surfaceAlt }]}>
        <AppText color={value ? 'primary' : 'muted'}>{value ? formatDate(value) : 'Add date'}</AppText>
      </Pressable>
      {open && (
        <DatePickerModal
          initial={value}
          onCancel={() => setOpen(false)}
          onDone={(v) => {
            onChange(v);
            setOpen(false);
          }}
        />
      )}
    </View>
  );
}

function DatePickerModal({
  initial,
  onCancel,
  onDone,
}: {
  initial: DateValue | null;
  onCancel: () => void;
  onDone: (v: DateValue | null) => void;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [month, setMonth] = useState<number | null>(initial?.month ?? null);
  const [day, setDay] = useState<number | null>(initial?.day ?? null);
  const [yearText, setYearText] = useState(initial?.year ? String(initial.year) : '');

  const year = /^\d{4}$/.test(yearText) ? Number(yearText) : undefined;
  const maxDay = month ? daysInMonth(month, year) : 31;
  const validDay = day && day <= maxDay ? day : null;
  const yearInvalid = yearText !== '' && year === undefined;
  const canSave = month != null && validDay != null && !yearInvalid;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onCancel} statusBarTranslucent>
      {/* Lifts the sheet above the keyboard, and scrolls the year into view, while typing it. */}
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: t.overlay }}>
        <Pressable style={{ flex: 1 }} onPress={onCancel} accessibilityLabel="Cancel" />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: t.surface,
              paddingBottom: insets.bottom + space.lg,
            },
          ]}>
          <View style={styles.sheetHeader}>
            <HeaderTextButton title="Cancel" onPress={onCancel} />
            <AppText variant="bodyStrong">Choose date</AppText>
            <HeaderTextButton
              title="Done"
              strong
              disabled={!canSave}
              onPress={() =>
                canSave &&
                onDone({
                  month: month!,
                  day: validDay!,
                  ...(year ? { year } : {}),
                })
              }
            />
          </View>
          <KeyboardAwareScrollView
            bottomOffset={space.lg}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: space.lg, padding: space.lg }}>
            <View style={{ gap: space.sm }}>
              <AppText variant="section" color="secondary">
                Month
              </AppText>
              <View style={styles.wrap}>
                {MONTH_NAMES.map((m, i) => (
                  <Chip
                    key={m}
                    label={m.slice(0, 3)}
                    accessibilityLabel={m}
                    selected={month === i + 1}
                    onPress={() => setMonth(i + 1)}
                  />
                ))}
              </View>
            </View>
            <View style={{ gap: space.sm }}>
              <AppText variant="section" color="secondary">
                Day
              </AppText>
              <View style={styles.wrap}>
                {Array.from({ length: maxDay }, (_, i) => i + 1).map((d) => (
                  <Pressable
                    key={d}
                    accessibilityRole="button"
                    accessibilityState={{ selected: validDay === d }}
                    onPress={() => setDay(d)}
                    style={[
                      styles.day,
                      {
                        backgroundColor: validDay === d ? t.accent : t.surfaceAlt,
                      },
                    ]}>
                    <AppText
                      style={{
                        color: validDay === d ? t.onAccent : t.text,
                        fontWeight: '600',
                      }}>
                      {d}
                    </AppText>
                  </Pressable>
                ))}
              </View>
            </View>
            <TextField
              label="Year (optional)"
              value={yearText}
              onChangeText={(s) => setYearText(s.replace(/\D/g, '').slice(0, 4))}
              keyboardType="number-pad"
              placeholder="e.g. 1995"
              maxLength={4}
            />
            {yearInvalid && (
              <AppText variant="small" color="secondary">
                Enter all four digits, or leave it blank.
              </AppText>
            )}
            {initial && <Button title="Remove date" kind="destructive" onPress={() => onDone(null)} />}
          </KeyboardAwareScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  field: {
    minHeight: 48,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    justifyContent: 'center',
  },
  sheet: {
    maxHeight: '85%',
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: space.lg,
    paddingTop: space.lg,
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  day: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
