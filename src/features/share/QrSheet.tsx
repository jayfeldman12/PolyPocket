/** Shows a share link as a QR code to scan with another phone's camera. */
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { QrCode } from '@/components/QrCode';
import { AppText, Button } from '@/components/ui';
import { MAX_SHARE_LINK_LENGTH } from '@/lib/share/link';
import { radius, space, useTheme } from '@/theme';

export function QrSheet({
  share,
  title,
  onClose,
}: {
  share: { link: string; leftOutPicture: boolean } | null;
  title: string;
  onClose: () => void;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const tooBig = !!share && share.link.length > MAX_SHARE_LINK_LENGTH;
  return (
    <Modal visible={!!share} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={[styles.backdrop, { backgroundColor: t.overlay }]} onPress={onClose} accessibilityLabel="Close" />
      {share && (
        <View style={[styles.sheet, { backgroundColor: t.surface, paddingBottom: insets.bottom + space.md }]}>
          <AppText variant="heading">{title}</AppText>
          {tooBig ? (
            <AppText color="secondary">
              That’s too much to fit in a QR code. Leave some things out, share fewer people at once, or send it as a file
              instead.
            </AppText>
          ) : (
            <>
              <View style={styles.code}>
                <QrCode value={share.link} size={Math.min(width - space.lg * 4, 340)} accessibilityLabel={`QR code for ${title}`} />
              </View>
              <AppText color="secondary">
                Scan it with the other phone’s camera to open it in PolyPocket.
                {share.leftOutPicture ? ' Pictures don’t fit in QR codes, so send a file to include them.' : ''}
              </AppText>
              <AppText variant="small" color="muted">
                Anyone who can see this code can read it.
              </AppText>
            </>
          )}
          <Button title="Done" onPress={onClose} />
        </View>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1 },
  sheet: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: space.lg, gap: space.md },
  code: { alignItems: 'center', paddingVertical: space.sm },
});
