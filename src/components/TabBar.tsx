import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { radius, space, useTheme } from '@/theme';

export interface TabDef<K extends string> {
  key: K;
  title: string;
}

/** Scrollable pill tabs used on the person screen. */
export function TabBar<K extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: TabDef<K>[];
  active: K;
  onChange: (k: K) => void;
}) {
  const t = useTheme();
  return (
    <View style={[styles.wrap, { borderBottomColor: t.border }]}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} accessibilityRole="tablist">
        {tabs.map((tab) => {
          const on = tab.key === active;
          return (
            <Pressable
              key={tab.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => onChange(tab.key)}
              style={[styles.tab, { backgroundColor: on ? t.accent : t.surfaceAlt }]}>
              <Text style={{ fontSize: 15, fontWeight: '600', color: on ? t.onAccent : t.textSecondary }}>{tab.title}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderBottomWidth: StyleSheet.hairlineWidth },
  row: { gap: space.sm, paddingHorizontal: space.lg, paddingBottom: space.md },
  tab: { paddingHorizontal: space.lg, paddingVertical: space.sm, borderRadius: radius.pill },
});
