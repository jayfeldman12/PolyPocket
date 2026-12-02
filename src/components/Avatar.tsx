import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { contentPositionFor, type Focus } from '@/lib/avatarFocus';
import { photoUri } from '@/lib/photos/storage';
import { initials } from '@/lib/text';
import { useTheme } from '@/theme';

/**
 * Profile picture if set, otherwise the emoji, otherwise initials (docs/SPEC.md §5.1).
 * `photoFile` is a file name in the photos directory (usually the thumbnail).
 */
export function Avatar({
  name,
  emoji,
  photoFile,
  photoUri: uri,
  focus,
  size = 48,
}: {
  name: string;
  emoji?: string | null;
  /** File name in the photos directory (usually the thumbnail). */
  photoFile?: string | null;
  /** Any image URI (e.g. a just-picked photo not stored yet). Wins over `photoFile`. */
  photoUri?: string | null;
  focus?: Focus | null;
  size?: number;
}) {
  const t = useTheme();
  const box = { width: size, height: size, borderRadius: size / 2 };
  const source = uri ?? (photoFile ? photoUri(photoFile) : null);
  if (source) {
    return (
      <Image
        source={{ uri: source }}
        contentFit="cover"
        contentPosition={contentPositionFor(focus)}
        // Don't let the image library write copies of private photos to its disk cache.
        cachePolicy="memory"
        style={[box, { backgroundColor: t.surfaceAlt }]}
        accessibilityIgnoresInvertColors
        accessible={false}
      />
    );
  }
  return (
    <View style={[box, styles.center, { backgroundColor: t.accentSoft }]} accessible={false}>
      {emoji ? (
        <Text style={{ fontSize: size * 0.5 }}>{emoji}</Text>
      ) : (
        <Text style={{ fontSize: size * 0.38, fontWeight: '700', color: t.accent }}>{initials(name) || '?'}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
});
