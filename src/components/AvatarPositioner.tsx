/**
 * Full-screen "choose what's centered" editor for profile pictures. Shows the whole photo
 * under a circular frame; drag to reposition. Resolves with a focal point (see avatarFocus.ts).
 *
 *   const focus = await positionAvatar(uri, currentFocus); // null if cancelled
 */
import { Image } from 'expo-image';
import { useState } from 'react';
import { Modal, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { coverSize, type Focus, focusToOffset, maxOffset, offsetToFocus } from '@/lib/avatarFocus';
import { space } from '@/theme';

import { AppText, Button, HeaderTextButton } from './ui';

interface Request {
  uri: string;
  initial: Focus | null;
  resolve: (f: Focus | null) => void;
}

const useRequest = create<{ request: Request | null }>(() => ({ request: null }));

export function positionAvatar(uri: string, initial: Focus | null = null): Promise<Focus | null> {
  return new Promise((resolve) => useRequest.setState({ request: { uri, initial, resolve } }));
}

/** Mount once near the root. */
export function AvatarPositionerHost() {
  const request = useRequest((s) => s.request);
  if (!request) return null;
  const finish = (f: Focus | null) => {
    useRequest.setState({ request: null });
    request.resolve(f);
  };
  return <Positioner key={request.uri} request={request} onFinish={finish} />;
}

function Positioner({ request, onFinish }: { request: Request; onFinish: (f: Focus | null) => void }) {
  const { width: screenW } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const frame = Math.min(screenW - space.xl * 2, 340);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const shown = size ? coverSize(size.width, size.height, frame) : { width: frame, height: frame };
  const maxX = maxOffset(shown.width, frame);
  const maxY = maxOffset(shown.height, frame);

  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);

  const onLoad = (w: number, h: number) => {
    if (size) return;
    setSize({ width: w, height: h });
    const s = coverSize(w, h, frame);
    const f = request.initial ?? { x: 0.5, y: 0.5 };
    tx.set(focusToOffset(f.x, s.width, frame));
    ty.set(focusToOffset(f.y, s.height, frame));
  };

  const pan = Gesture.Pan()
    .onStart(() => {
      startX.set(tx.get());
      startY.set(ty.get());
    })
    .onUpdate((e) => {
      tx.set(Math.min(maxX, Math.max(-maxX, startX.get() + e.translationX)));
      ty.set(Math.min(maxY, Math.max(-maxY, startY.get() + e.translationY)));
    });

  const imageStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.get() }, { translateY: ty.get() }],
  }));

  const done = () =>
    onFinish({
      x: offsetToFocus(tx.get(), shown.width, frame),
      y: offsetToFocus(ty.get(), shown.height, frame),
    });

  const hint =
    maxY > 0 && maxX === 0
      ? 'Drag up or down to choose what’s centered.'
      : maxX > 0 && maxY === 0
        ? 'Drag left or right to choose what’s centered.'
        : 'Drag to choose what’s centered.';

  // A ring with a huge border dims everything outside the circular frame.
  const dim = 2000;

  return (
    <Modal visible animationType="fade" onRequestClose={() => onFinish(null)} statusBarTranslucent>
      <GestureHandlerRootView style={styles.root}>
        <GestureDetector gesture={pan}>
          <View style={styles.stage} accessibilityLabel="Profile picture position. Drag to move.">
            <Animated.View style={[{ width: shown.width, height: shown.height }, imageStyle]}>
              <Image
                source={{ uri: request.uri }}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
                cachePolicy="memory"
                onLoad={(e) => onLoad(e.source.width, e.source.height)}
              />
            </Animated.View>
            <View
              pointerEvents="none"
              style={[
                styles.ring,
                {
                  width: frame + dim * 2,
                  height: frame + dim * 2,
                  borderRadius: frame / 2 + dim,
                  borderWidth: dim,
                },
              ]}
            />
            <View pointerEvents="none" style={[styles.outline, { width: frame, height: frame, borderRadius: frame / 2 }]} />
          </View>
        </GestureDetector>

        <View style={[styles.top, { paddingTop: insets.top + space.md }]} pointerEvents="box-none">
          <HeaderTextButton title="Cancel" onPress={() => onFinish(null)} />
          <AppText variant="bodyStrong" style={styles.light}>
            Profile picture
          </AppText>
          <View style={{ width: 56 }} />
        </View>
        <View style={[styles.bottom, { paddingBottom: insets.bottom + space.lg }]} pointerEvents="box-none">
          <AppText style={[styles.light, { textAlign: 'center' }]}>{hint}</AppText>
          <Button title="Use photo" onPress={done} disabled={!size} />
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  ring: { position: 'absolute', borderColor: 'rgba(0,0,0,0.6)' },
  outline: { position: 'absolute', borderWidth: 2, borderColor: 'rgba(255,255,255,0.85)' },
  top: {
    backgroundColor: 'rgba(0,0,0,0.7)',
    paddingBottom: space.md,
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
  },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    gap: space.md,
    paddingHorizontal: space.xl,
    paddingTop: space.lg,
    backgroundColor: 'rgba(0,0,0,0.7)',
  },
  light: { color: '#fff' },
});
