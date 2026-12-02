/** The label color palette as a grid of swatches, and a bottom sheet that shows it. */
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LABEL_COLORS } from '@/lib/labelColors';
import { radius, space, useTheme } from '@/theme';

import { Chip, AppText } from './ui';

export function ColorSwatches({ value, onChange }: { value: string | null; onChange: (hex: string) => void }) {
  const t = useTheme();
  return (
    <View style={styles.grid} accessibilityRole="radiogroup">
      {LABEL_COLORS.map((c) => {
        const on = value?.toUpperCase() === c.hex.toUpperCase();
        return (
          <Pressable
            key={c.key}
            accessibilityRole="radio"
            accessibilityLabel={c.name}
            accessibilityState={{ selected: on }}
            hitSlop={4}
            onPress={() => onChange(c.hex)}
            style={[styles.swatch, { backgroundColor: c.hex, borderColor: on ? t.text : 'transparent' }]}
          />
        );
      })}
    </View>
  );
}

/** Pick a color for one label. `isNew` changes the note (an existing label changes everywhere). */
export function LabelColorSheet({
  label,
  color,
  isNew,
  onPick,
  onClose,
}: {
  label: string | null;
  color: string | null;
  isNew: boolean;
  onPick: (hex: string) => void;
  onClose: () => void;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={!!label} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={[styles.backdrop, { backgroundColor: t.overlay }]} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { backgroundColor: t.surface, paddingBottom: insets.bottom + space.lg }]}>
        {label && (
          <View style={styles.header}>
            <Chip label={label} color={color} />
            <AppText variant="small" color="secondary">
              {isNew ? 'Color for this new label.' : 'Changes this label’s color everywhere it’s used, when you save.'}
            </AppText>
          </View>
        )}
        <ColorSwatches
          value={color}
          onChange={(hex) => {
            onPick(hex);
            onClose();
          }}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  swatch: { width: 40, height: 40, borderRadius: radius.pill, borderWidth: 3 },
  backdrop: { flex: 1 },
  sheet: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: space.lg,
    gap: space.md,
  },
  header: { gap: space.sm, alignItems: 'flex-start' },
});
