/** Bottom sheet for choosing exactly which people the table shows. */
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { AppText, Button, Divider } from '@/components/ui';
import type { TablePersonRow } from '@/db/repo/diet';
import { radius, space, useTheme } from '@/theme';

export function PeoplePicker({
  visible,
  people,
  selected,
  onChange,
  onClose,
}: {
  visible: boolean;
  people: TablePersonRow[];
  selected: ReadonlySet<string>;
  onChange: (ids: Set<string>) => void;
  onClose: () => void;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onChange(next);
  };
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={[styles.backdrop, { backgroundColor: t.overlay }]} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { backgroundColor: t.surface, paddingBottom: insets.bottom + space.md }]}>
        <View style={styles.header}>
          <AppText variant="heading" style={{ flex: 1 }}>
            Choose people
          </AppText>
          {selected.size > 0 && <Button title="Everyone" kind="plain" onPress={() => onChange(new Set())} />}
        </View>
        <ScrollView style={{ maxHeight: 420 }}>
          {people.map((p, i) => {
            const on = selected.has(p.id);
            return (
              <View key={p.id}>
                {i > 0 && <Divider />}
                <Pressable
                  onPress={() => toggle(p.id)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}>
                  <Avatar name={p.name} emoji={p.emoji} photoFile={p.avatarThumb} focus={p.avatarFocus} size={36} />
                  <AppText style={{ flex: 1 }}>{p.isSelf ? `${p.name} (you)` : p.name}</AppText>
                  <View style={[styles.check, { borderColor: on ? t.accent : t.border, backgroundColor: on ? t.accent : 'transparent' }]}>
                    {on && <Icon name="check" size={16} color={t.onAccent} />}
                  </View>
                </Pressable>
              </View>
            );
          })}
        </ScrollView>
        <Button title="Done" onPress={onClose} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1 },
  sheet: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: space.lg, gap: space.md },
  header: { flexDirection: 'row', alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm, minHeight: 52 },
  check: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
