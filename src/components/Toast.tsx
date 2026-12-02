/**
 * A short confirmation that slides up at the bottom and goes away by itself ("Added Jordan").
 * For results that need no answer; questions and errors stay as alerts.
 *
 *   showToast('Added Jordan')
 */
import { useEffect } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { radius, space, useTheme } from '@/theme';

import { Icon } from './Icon';

const VISIBLE_MS = 3500;
/** Clears the bottom tab bar, where most toasts land. */
const ABOVE_TABS = 88;

const useToast = create<{ toast: { id: number; message: string } | null }>(() => ({ toast: null }));
let nextId = 1;

export function showToast(message: string) {
  useToast.setState({ toast: { id: nextId++, message } });
  AccessibilityInfo.announceForAccessibility(message);
}

/** Mount once near the root. */
export function ToastHost() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast((s) => s.toast);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => {
      // Only if a newer toast hasn't replaced it.
      if (useToast.getState().toast?.id === toast.id) useToast.setState({ toast: null });
    }, VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, styles.layer, { paddingBottom: insets.bottom + ABOVE_TABS }]}>
      {toast && (
        <Animated.View key={toast.id} entering={FadeInDown.duration(220)} exiting={FadeOutDown.duration(200)}>
          <Pressable
            onPress={() => useToast.setState({ toast: null })}
            accessibilityRole="button"
            accessibilityLabel={`${toast.message}. Dismiss`}
            style={[styles.toast, { backgroundColor: t.text }]}>
            <Icon name="check" size={18} color={t.background} />
            <Text style={[styles.text, { color: t.background }]}>{toast.message}</Text>
          </Pressable>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: space.lg },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.pill,
    maxWidth: 520,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 6,
  },
  text: { fontSize: 15, fontWeight: '600', flexShrink: 1 },
});
