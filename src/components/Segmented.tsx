import { Pressable, StyleSheet, Text, View } from 'react-native';

import { radius, space, useTheme } from '@/theme';

/** A two-or-three way switch (e.g. "By item | By person"). */
export function Segmented<K extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: {
  options: { key: K; title: string }[];
  value: K;
  onChange: (k: K) => void;
  accessibilityLabel: string;
}) {
  const t = useTheme();
  return (
    <View style={[styles.wrap, { backgroundColor: t.surfaceAlt }]} accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.key)}
            style={[styles.option, on && [styles.on, { backgroundColor: t.surface }]]}>
            <Text style={{ fontSize: 14, fontWeight: '600', color: on ? t.text : t.textSecondary }}>{o.title}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', borderRadius: radius.md, padding: 3 },
  option: { flex: 1, minHeight: 38, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md - 3, paddingHorizontal: space.sm },
  on: { shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
});
