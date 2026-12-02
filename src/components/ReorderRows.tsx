/**
 * Vertical drag-to-reorder list for use inside a `ScrollViewContainer` (e.g. edit forms).
 * Each row gets a drag handle; long-pressing the handle starts the drag.
 */
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { NestedReorderableList, reorderItems, useReorderableDrag } from 'react-native-reorderable-list';

import { space, useTheme } from '@/theme';

import { Icon } from './Icon';

export function ReorderRows<T>({
  items,
  keyOf,
  onChange,
  renderRow,
}: {
  items: T[];
  keyOf: (item: T) => string;
  onChange: (items: T[]) => void;
  renderRow: (item: T, index: number) => ReactNode;
}) {
  return (
    <NestedReorderableList
      data={items}
      keyExtractor={keyOf}
      scrollEnabled={false}
      onReorder={({ from, to }) => onChange(reorderItems(items, from, to))}
      renderItem={({ item, index }) => <Row>{renderRow(item, index)}</Row>}
      ItemSeparatorComponent={() => <View style={{ height: space.sm }} />}
    />
  );
}

function Row({ children }: { children: ReactNode }) {
  const drag = useReorderableDrag();
  const t = useTheme();
  return (
    <View style={styles.row}>
      <Pressable
        onLongPress={drag}
        delayLongPress={150}
        accessibilityLabel="Reorder. Long press and drag."
        hitSlop={12}
        style={styles.handle}>
        <Icon name="drag" size={18} color={t.textMuted} />
      </Pressable>
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  handle: { paddingTop: 14, paddingBottom: 8, paddingHorizontal: 6 },
});
