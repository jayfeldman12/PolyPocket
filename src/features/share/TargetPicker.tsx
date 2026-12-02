/** Where a received profile goes: a new person, merged into someone (or you), or skipped. */
import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { AppText, Button, Divider } from '@/components/ui';
import type { TablePersonRow } from '@/db/repo/diet';
import { radius, space, useTheme } from '@/theme';

export type Target = { kind: 'new' } | { kind: 'skip' } | { kind: 'merge'; id: string };

export function sameTarget(a: Target, b: Target): boolean {
  return a.kind === b.kind && (a.kind !== 'merge' || (b.kind === 'merge' && a.id === b.id));
}

export function TargetPicker({
  visible,
  incomingName,
  people,
  value,
  onChange,
  onClose,
}: {
  visible: boolean;
  incomingName: string;
  /** You first, then people. */
  people: TablePersonRow[];
  value: Target;
  onChange: (t: Target) => void;
  onClose: () => void;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const pick = (target: Target) => {
    onChange(target);
    onClose();
  };
  const bubble = (icon: 'add' | 'close') => (
    <View style={[styles.bubble, { backgroundColor: t.accentSoft }]}>
      <Icon name={icon} size={18} color={t.accent} />
    </View>
  );
  const row = (target: Target, title: string, leading: ReactNode, subtitle?: string) => (
    <TargetRow on={sameTarget(target, value)} onPress={() => pick(target)} title={title} subtitle={subtitle} leading={leading} />
  );
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={[styles.backdrop, { backgroundColor: t.overlay }]} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { backgroundColor: t.surface, paddingBottom: insets.bottom + space.md }]}>
        <AppText variant="heading">{incomingName}</AppText>
        <ScrollView style={{ maxHeight: 460 }}>
          {row({ kind: 'new' }, 'Add as a new person', bubble('add'))}
          <Divider />
          {row({ kind: 'skip' }, 'Don’t import', bubble('close'))}
          <AppText variant="section" color="secondary" style={{ marginTop: space.md, marginBottom: space.xs }}>
            Merge into
          </AppText>
          {people.map((p, i) => (
            <View key={p.id}>
              {i > 0 && <Divider />}
              {row(
                { kind: 'merge', id: p.id },
                p.isSelf ? `${p.name} (you)` : p.name,
                <Avatar name={p.name} emoji={p.emoji} photoFile={p.avatarThumb} focus={p.avatarFocus} size={36} />,
                p.isSelf ? 'Your own profile' : undefined,
              )}
            </View>
          ))}
        </ScrollView>
        <Button title="Cancel" kind="plain" onPress={onClose} />
      </View>
    </Modal>
  );
}

function TargetRow({
  on,
  onPress,
  title,
  subtitle,
  leading,
}: {
  on: boolean;
  onPress: () => void;
  title: string;
  subtitle?: string;
  leading: ReactNode;
}) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}>
      {leading}
      <View style={{ flex: 1 }}>
        <AppText>{title}</AppText>
        {subtitle && (
          <AppText variant="small" color="secondary">
            {subtitle}
          </AppText>
        )}
      </View>
      {on && <Icon name="check" size={20} color={t.accent} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1 },
  sheet: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: space.lg, gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm, minHeight: 52 },
  bubble: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
});
