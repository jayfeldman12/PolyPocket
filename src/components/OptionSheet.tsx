/**
 * Cross-platform action sheet. iOS uses the native ActionSheetIOS; Android gets a simple
 * bottom sheet (Android's Alert is limited to three buttons).
 *
 *   showOptions({ title: 'Profile picture', options: [{ label: 'Take photo', onPress }] })
 */
import { ActionSheetIOS, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { font, radius, space, useTheme } from '@/theme';

import { AppText, Divider } from './ui';

export interface SheetOption {
  label: string;
  onPress: () => void;
  destructive?: boolean;
}

interface SheetRequest {
  title?: string;
  message?: string;
  options: SheetOption[];
}

const useSheet = create<{ request: SheetRequest | null }>(() => ({ request: null }));

export function showOptions(req: SheetRequest) {
  if (Platform.OS === 'ios') {
    const labels = [...req.options.map((o) => o.label), 'Cancel'];
    const destructiveButtonIndex = req.options.map((o, i) => (o.destructive ? i : -1)).filter((i) => i >= 0);
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: req.title,
        message: req.message,
        options: labels,
        cancelButtonIndex: labels.length - 1,
        destructiveButtonIndex,
      },
      (i) => {
        if (i < req.options.length) req.options[i].onPress();
      },
    );
    return;
  }
  useSheet.setState({ request: req });
}

/** Mount once near the root (Android only renders anything). */
export function OptionSheetHost() {
  const request = useSheet((s) => s.request);
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const close = () => useSheet.setState({ request: null });
  if (Platform.OS === 'ios') return null;

  return (
    <Modal visible={!!request} transparent animationType="slide" onRequestClose={close} statusBarTranslucent>
      <Pressable style={[styles.backdrop, { backgroundColor: t.overlay }]} onPress={close} accessibilityLabel="Close" />
      <View style={[styles.sheet, { backgroundColor: t.surface, paddingBottom: insets.bottom + space.sm }]}>
        {(request?.title || request?.message) && (
          <View style={styles.header}>
            {request?.title && <AppText variant="bodyStrong">{request.title}</AppText>}
            {request?.message && (
              <AppText variant="small" color="secondary">
                {request.message}
              </AppText>
            )}
          </View>
        )}
        {request?.options.map((o, i) => (
          <View key={o.label}>
            {(i > 0 || request.title) && <Divider />}
            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => [styles.option, { opacity: pressed ? 0.6 : 1 }]}
              onPress={() => {
                close();
                o.onPress();
              }}>
              <AppText style={[font.body, { color: o.destructive ? t.destructive : t.text }]}>{o.label}</AppText>
            </Pressable>
          </View>
        ))}
        <Divider />
        <Pressable accessibilityRole="button" style={styles.option} onPress={close}>
          <AppText variant="bodyStrong" color="accent">
            Cancel
          </AppText>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1 },
  sheet: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, paddingTop: space.sm },
  header: { paddingHorizontal: space.xl, paddingVertical: space.md, gap: space.xs },
  option: { paddingHorizontal: space.xl, paddingVertical: space.lg },
});
