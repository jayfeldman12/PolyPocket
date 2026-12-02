import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Label } from '@/db/schema';
import { chipBackground, plannedLabelColors, readableChipText } from '@/lib/labelColors';
import { normalizeForSearch } from '@/lib/text';
import { radius, space, useTheme } from '@/theme';

import { Icon } from './Icon';
import { LabelColorSheet } from './LabelColors';
import { ReorderRows } from './ReorderRows';
import { AppText, Chip, IconButton, TextField } from './ui';

/**
 * Edits an ordered list of label names. Existing labels autocomplete; new names are
 * created on save. The first label is the one shown on the home list. Tapping a label picks
 * its color (for an existing label, that changes it everywhere once saved).
 */
export function LabelEditor({
  value,
  onChange,
  text,
  onTextChange: setText,
  allLabels,
  colors,
  onColorsChange,
}: {
  value: string[];
  onChange: (names: string[]) => void;
  /** Contents of the "Add a label" box. Owned by the parent so Save can include it. */
  text: string;
  onTextChange: (text: string) => void;
  allLabels: Label[];
  /** Colors picked here, by lowercase name. Saved with the rest of the draft. */
  colors: Record<string, string>;
  onColorsChange: (colors: Record<string, string>) => void;
}) {
  const t = useTheme();
  const [picking, setPicking] = useState<string | null>(null);
  const planned = plannedLabelColors(value, allLabels, colors);
  const colorOf = (name: string) => planned.get(name.toLowerCase()) ?? null;
  const isExisting = (name: string) => allLabels.some((l) => l.name.toLowerCase() === name.toLowerCase());
  const chosen = new Set(value.map((v) => v.toLowerCase()));

  const q = normalizeForSearch(text);
  const suggestions = allLabels
    .filter((l) => !chosen.has(l.name.toLowerCase()))
    .filter((l) => !q || normalizeForSearch(l.name).includes(q))
    .slice(0, 12);

  const add = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed || chosen.has(trimmed.toLowerCase())) {
      setText('');
      return;
    }
    // Reuse the existing label's capitalization when it matches case-insensitively.
    const existing = allLabels.find((l) => l.name.toLowerCase() === trimmed.toLowerCase());
    onChange([...value, existing?.name ?? trimmed]);
    setText('');
  };

  return (
    <View style={{ gap: space.sm }}>
      <AppText variant="small" color="secondary">
        Labels{value.length > 1 ? ' — the first one shows on the home screen' : ''}
      </AppText>
      {value.length > 0 && (
        <ReorderRows
          items={value}
          keyOf={(n) => n.toLowerCase()}
          onChange={onChange}
          renderRow={(name, i) => {
            const color = colorOf(name);
            const fg = color ? readableChipText(color, t.surface, t.dark) : t.text;
            return (
              <View style={[styles.labelRow, { backgroundColor: color ? chipBackground(color, t.surface) : t.surfaceAlt }]}>
                <Pressable
                  onPress={() => setPicking(name)}
                  accessibilityRole="button"
                  accessibilityLabel={`${name}. Change color`}
                  style={styles.labelMain}>
                  <View style={[styles.dot, { backgroundColor: color ?? t.accent }]} />
                  <AppText style={{ flex: 1, color: fg, fontWeight: '600' }} numberOfLines={1}>
                    {name}
                    {i === 0 && value.length > 1 ? (
                      <AppText variant="small" style={{ color: fg, fontWeight: '400' }}>
                        {'  '}shown first
                      </AppText>
                    ) : null}
                  </AppText>
                  <Icon name="palette" size={16} color={fg} />
                </Pressable>
                <IconButton
                  icon="close"
                  size={16}
                  color={fg}
                  label={`Remove label ${name}`}
                  onPress={() => onChange(value.filter((v) => v !== name))}
                />
              </View>
            );
          }}
        />
      )}
      <TextField
        value={text}
        onChangeText={setText}
        placeholder="Add a label (e.g. Partner, Friend)"
        returnKeyType="done"
        submitBehavior="submit"
        onSubmitEditing={() => add(text)}
        autoCapitalize="words"
        accessibilityLabel="Add a label"
      />
      {(suggestions.length > 0 || (q && !allLabels.some((l) => normalizeForSearch(l.name) === q))) && (
        <View style={styles.wrap}>
          {q && !allLabels.some((l) => normalizeForSearch(l.name) === q) && (
            <Chip label={`Create “${text.trim()}”`} onPress={() => add(text)} />
          )}
          {suggestions.map((l) => (
            <Chip key={l.id} label={l.name} color={l.color} onPress={() => add(l.name)} />
          ))}
        </View>
      )}
      <LabelColorSheet
        label={picking}
        color={picking ? colorOf(picking) : null}
        isNew={picking ? !isExisting(picking) : false}
        onPick={(hex) => picking && onColorsChange({ ...colors, [picking.toLowerCase()]: hex })}
        onClose={() => setPicking(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    paddingRight: space.xs,
    minHeight: 48,
  },
  labelMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingLeft: space.md, alignSelf: 'stretch' },
  dot: { width: 10, height: 10, borderRadius: 5 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
